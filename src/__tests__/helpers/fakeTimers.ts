import type { PollTimers } from '../../lib/challenge-poller';

// ─── A deterministic clock with timers, for the poller and the engine driver ──
//
// `advanceTo(t)` runs every timer due up to `t` in time order, setting `now()`
// to each one's time, and drains promise callbacks after each, so async work
// that awaits a timer (a fetch that takes 1 s) resolves at the right moment.

export interface FakeClock {
  timers: PollTimers;
  now(): number;
  advanceTo(t: number): Promise<void>;
  advanceBy(ms: number): Promise<void>;
  pending(): number;
  /** A promise that resolves `ms` from now on this clock. */
  sleep(ms: number): Promise<void>;
}

export async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
}

export function createFakeClock(start = 0): FakeClock {
  let now = start;
  let nextId = 1;
  const queue = new Map<number, { at: number; fn: () => void }>();
  const timers: PollTimers = {
    set(fn, ms) {
      const id = nextId++;
      queue.set(id, { at: now + ms, fn });
      return id;
    },
    clear(handle) {
      queue.delete(handle as number);
    },
  };
  async function advanceTo(t: number): Promise<void> {
    await flushMicrotasks();
    for (;;) {
      const due = [...queue.entries()].filter(([, v]) => v.at <= t).sort((a, b) => a[1].at - b[1].at || a[0] - b[0]);
      const first = due[0];
      if (!first) break;
      queue.delete(first[0]);
      now = first[1].at;
      first[1].fn();
      await flushMicrotasks();
    }
    now = t;
  }
  return {
    timers,
    now: () => now,
    advanceTo,
    advanceBy: (ms) => advanceTo(now + ms),
    pending: () => queue.size,
    sleep: (ms) => new Promise<void>((resolve) => timers.set(resolve, ms)),
  };
}
