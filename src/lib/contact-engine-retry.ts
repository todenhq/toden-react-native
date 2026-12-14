// ─── The automatic resend retry, held behind a check ─────────────────────────
//
// Round 3 decision 3 (review M5-SEC-09). The one automatic retry with the
// same clientRequestId is due 1 s after attempt 1 got no answer. A check out
// on the step holds it: it re-checks every 1 s and goes as soon as no check is
// out. Once 15 s have passed since it was due with a check still out, it is
// dropped (`drop(now)`, the reducer's `retryDropped`): nothing is sent, and
// the next tap reuses the id under the 60 s rule. Before, the hold had no
// limit, so a stalled check refused every tap and replayed a stale id.
// Pure apart from the injected timers; mirrors web's driver and Flutter's
// controller.

import type { PollTimers } from './challenge-poller';

/** When the retry is first due, after attempt 1's lost answer. */
export const RESEND_RETRY_DELAY_MS = 1000;
/** The shared `retryBehindCheckMaxMs`: the longest a check may hold the retry. */
export const RETRY_BEHIND_CHECK_MAX_MS = 15_000;

export interface ScheduledRetry {
  /** Still waiting to fire or to be dropped. */
  active(): boolean;
  cancel(): void;
}

export function scheduleRetry(options: {
  timers: PollTimers;
  now: () => number;
  /** A check is out on the step. */
  checking: () => boolean;
  fire: () => void;
  drop: (atMs: number) => void;
}): ScheduledRetry {
  const { timers, now, checking, fire, drop } = options;
  let handle: unknown = null;
  let dueAtMs: number | null = null;

  const due = (): void => {
    handle = null;
    const at = now();
    dueAtMs ??= at;
    if (!checking()) return fire();
    if (at - dueAtMs >= RETRY_BEHIND_CHECK_MAX_MS) return drop(at);
    handle = timers.set(due, RESEND_RETRY_DELAY_MS);
  };
  handle = timers.set(due, RESEND_RETRY_DELAY_MS);

  return {
    active: () => handle !== null,
    cancel() {
      if (handle !== null) timers.clear(handle);
      handle = null;
    },
  };
}
