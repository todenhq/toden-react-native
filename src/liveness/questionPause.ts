import type { LivenessPhase } from './types';

// ---------------------------------------------------------------------------
// The liveness check while "Leave verification?" is up (components/leaveGuard).
//
// The question opens over the liveness camera. While it is up nothing timed
// runs: the challenge's countdown is stopped (below), frames are not judged
// (no gesture passes, no face is lost, no ready pause or hold advances), the
// next challenge after one that just passed waits, a running flash is cut, the
// shutter's wait holds and the voice stops. Only the continuity guard keeps
// watching, so a face that stays is still vouched for.
//
// Keep going restarts the CURRENT challenge with a fresh, full clock and
// cleared gesture windows, as a second face leaving already does, rather than
// resuming mid-gesture: the windows would join frames from before the
// question to frames after it, across a gap spent reading the sheet. A cut
// flash runs again from the start, not counted as its retry. A break seen
// while the question was up starts the run again from positioning, as a face
// back after a gap does: never a failure. Leave keeps everything stopped, so
// it records no failed attempt.
//
// The same rules as the web SDK's liveness/question-pause.ts and the Flutter
// SDK's LivenessNotifier.
// ---------------------------------------------------------------------------

type Timers = {
  setInterval: (fn: () => void, ms: number) => ReturnType<typeof setInterval>;
  clearInterval: (id: ReturnType<typeof setInterval>) => void;
};

/**
 * A challenge's countdown, one tick a second, that the question stops. A
 * start while it is stopped does nothing: Keep going starts the challenge's
 * clock again in full.
 */
export class ChallengeCountdown {
  private timer: ReturnType<typeof setInterval> | null = null;
  private stopped = false;

  constructor(
    private readonly timers: Timers = {
      setInterval: (fn, ms) => setInterval(fn, ms),
      clearInterval: (id) => clearInterval(id),
    },
  ) {}

  /** Counts `seconds` down: `tick` with what is left, `timeout` at none. */
  start(seconds: number, tick: (remaining: number) => void, timeout: () => void): void {
    this.cancel();
    if (this.stopped) return;
    let remaining = seconds;
    this.timer = this.timers.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        this.cancel();
        timeout();
      } else {
        tick(remaining);
      }
    }, 1000);
  }

  cancel(): void {
    if (this.timer !== null) this.timers.clearInterval(this.timer);
    this.timer = null;
  }

  /** The question is up: the clock stops, and no start runs one. */
  pause(): void {
    this.stopped = true;
    this.cancel();
  }

  /** It was answered with Keep going: the challenge starts its clock again. */
  resume(): void {
    this.stopped = false;
  }

  get running(): boolean {
    return this.timer !== null;
  }
}

/** What Keep going does for the step on show. */
export type QuestionResume =
  | 'restart-run'
  | 'restart-challenge'
  | 'next-challenge'
  | 'rerun-flash'
  | 'restart-capture'
  | 'restart-ready'
  | 'nothing';

/**
 * PURE. What Keep going does: never a failure. `broke` is a break the
 * continuity guard saw while the question was up; `nextHeld` a challenge
 * that passed just before it, whose successor waited; `flashCut` a flash
 * sequence the question cut.
 */
export function questionResume({
  phase,
  broke,
  nextHeld,
  flashCut,
}: {
  phase: LivenessPhase;
  broke: boolean;
  nextHeld: boolean;
  flashCut: boolean;
}): QuestionResume {
  if (phase === 'loading' || phase === 'complete' || phase === 'failed') return 'nothing';
  if (broke) return 'restart-run';
  switch (phase) {
    case 'positioning':
      return 'restart-ready';
    case 'challenge':
      return 'restart-challenge';
    case 'challenge_passed':
      return nextHeld ? 'next-challenge' : 'nothing';
    case 'flash':
      return flashCut ? 'rerun-flash' : 'nothing';
    case 'capturing':
      return 'restart-capture';
  }
}
