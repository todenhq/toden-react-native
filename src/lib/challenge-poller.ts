// ─── Polling a code's delivery, bounded ──────────────────────────────────────
//
// While a code's delivery is pending or unknown, the step asks
// `GET /contact/challenges/:id` every 3 s, at most 10 times per budget key,
// plus at most one call after a restart that left one unanswered (below). Ticks
// are chained timers, never an interval, so they never overlap. A `skip` (a
// send, resend or check is in flight) reschedules without counting, but only
// MAX_CONSECUTIVE_POLL_SKIPS times in a row: the next skip counts as a used
// poll, so a request that never answers cannot hold the chain for ever (round
// 5 decision 5, M5-SEC5-03). A run
// token makes `stop()` and `start()` final: a tick still fetching when either
// runs resolves into nothing, so there is only ever one chain. Pure apart from
// the injected timers; design M5 4.1, pinned by the `poller` vectors.
//
// One budget per code (review M5-SEC-03): `start(budget)` names the code (the
// driver passes challenge and code epoch), and a restart for the same code
// keeps the count, so replayed sends cannot buy more polls (beyond that one
// call). A restart with the budget spent and no call owed fetches nothing and reports exhausted on a 0 ms timer
// (under the run token), not inside the `start()` call. Only a new budget key
// resets the count. A tick still out when `stop()` runs counts as a used poll
// at once: Core received the call, and the run token means its outcome
// changes nothing here (on a disposal the driver also drops its answer), so
// the cap per code holds across any number of disposals (round 8, QA7-03).
// A same-key `start()` counts a tick still out the same way (round 9, QA8-02),
// so replayed sends cannot buy polls either. When that count spent the budget,
// the dropped call's answer is lost, so that start (a replay) or the next
// same-key start (a return) may make one more call, once per key in all (QA8-01): the cap is at most `maxPolls`,
// plus one call after a restart that a disposal or replay left unanswered.
// Flutter's `stop()` does not count it: its controller is never revived.
// Mirrors Flutter's config/challenge_poller.dart.

export type PollTick = 'continue' | 'stop' | 'skip';

export interface PollTimers {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export const POLL_INTERVAL_MS = 3000;
export const MAX_POLLS = 10;
/** A poll that skips behind another request reschedules this many times in a row; the next skip counts as a poll. */
export const MAX_CONSECUTIVE_POLL_SKIPS = 5;

export const defaultPollTimers: PollTimers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export interface ChallengePoller {
  /** (Re)starts for the code `budget` names; the first tick is one interval from now. */
  start(budget?: unknown): void;
  stop(): void;
  running(): boolean;
}

export function createChallengePoller(options: {
  tick: () => Promise<PollTick>;
  onExhausted: () => void;
  intervalMs?: number;
  /** The wait before the next poll, given the polls already counted; `intervalMs` when absent. */
  intervalFor?: (polled: number) => number;
  maxPolls?: number;
  timers?: PollTimers;
}): ChallengePoller {
  const { tick, onExhausted, intervalMs = POLL_INTERVAL_MS, maxPolls = MAX_POLLS } = options;
  const timers = options.timers ?? defaultPollTimers;
  let run = 0;
  let count = 0;
  let skips = 0;
  let budgetKey: unknown;
  let active = false;
  let pending: unknown = null;
  /** The run whose tick is out now, or -1. */
  let ticking = -1;
  /** The code's last poll was counted unanswered at a stop or restart; `granted` once its one extra call was given. */
  let owed = false;
  let granted = false;

  const clearPending = (): void => {
    if (pending !== null) timers.clear(pending);
    pending = null;
  };

  const schedule = (token: number): void => {
    pending = timers.set(() => {
      pending = null;
      void fire(token);
    }, options.intervalFor ? options.intervalFor(count) : intervalMs);
  };

  /** A tick out now is a used poll; under the new run token its outcome changes nothing here. */
  const countOut = (): void => {
    if (ticking !== run) return;
    ticking = -1;
    count += 1;
    if (count >= maxPolls && !granted) owed = true;
  };

  async function fire(token: number): Promise<void> {
    let result: PollTick;
    ticking = token;
    try {
      result = await tick();
    } catch {
      // A tick that throws counts as a poll, like a transport failure.
      result = 'continue';
    }
    if (ticking === token) ticking = -1;
    if (token !== run) return;
    if (result === 'stop') {
      active = false;
      return;
    }
    if (result === 'skip') {
      skips = (skips + 1) % (MAX_CONSECUTIVE_POLL_SKIPS + 1);
      // The sixth skip in a row is a used poll.
      if (skips !== 0) return schedule(token);
    } else {
      skips = 0;
    }
    count += 1;
    if (count >= maxPolls) {
      active = false;
      onExhausted();
      return;
    }
    schedule(token);
  }

  return {
    start(budget) {
      if (budget !== budgetKey) [count, skips, owed, granted] = [0, 0, false, false];
      else countOut();
      budgetKey = budget;
      run += 1;
      clearPending();
      if (count >= maxPolls && owed) [count, owed, granted] = [maxPolls - 1, false, true];
      active = true;
      if (count < maxPolls) return schedule(run);
      const token = run;
      pending = timers.set(() => {
        pending = null;
        if (token !== run) return;
        active = false;
        onExhausted();
      }, 0);
    },
    stop() {
      countOut();
      run += 1;
      clearPending();
      active = false;
    },
    running: () => active,
  };
}
