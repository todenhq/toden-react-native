import { readFileSync } from 'fs';
import { join } from 'path';

import { ChallengeCountdown, questionResume } from '../liveness/questionPause';
import type { LivenessPhase } from '../liveness/types';

// The liveness check while "Leave verification?" is up (user request
// 2026-11-29). The question opens over the liveness camera; before, the
// challenge's countdown kept running underneath it and frames kept being
// judged, so someone who stopped to read it came back to "Time's up", a failed
// check that counts against maxLivenessAttempts, and a Leave after that had
// already recorded one. Now nothing timed runs while it is up, Keep going
// restarts the current challenge with a full clock, and Leave records nothing.

const SRC = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

describe("the challenge's countdown", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('does not move while the question is up', () => {
    const countdown = new ChallengeCountdown();
    const ticks: number[] = [];
    const timeout = jest.fn();
    countdown.start(8, (left) => ticks.push(left), timeout);
    jest.advanceTimersByTime(3000);
    expect(ticks).toEqual([7, 6, 5]);

    countdown.pause();
    jest.advanceTimersByTime(60_000);
    expect(ticks).toEqual([7, 6, 5]);
    expect(timeout).not.toHaveBeenCalled();
    // The next challenge, starting under the question, waits for it too.
    countdown.start(8, (left) => ticks.push(left), timeout);
    jest.advanceTimersByTime(60_000);
    expect(timeout).not.toHaveBeenCalled();
    expect(countdown.running).toBe(false);
  });

  it('Keep going gives the challenge its full clock again', () => {
    const countdown = new ChallengeCountdown();
    const timeout = jest.fn();
    countdown.start(8, () => {}, timeout);
    jest.advanceTimersByTime(7000);
    countdown.pause();
    jest.advanceTimersByTime(30_000);
    countdown.resume();
    countdown.start(8, () => {}, timeout);
    jest.advanceTimersByTime(7000);
    expect(timeout).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1000);
    expect(timeout).toHaveBeenCalledTimes(1);
  });

  it('Leave records no failed attempt: the step goes with the clock stopped', () => {
    const countdown = new ChallengeCountdown();
    const timeout = jest.fn();
    countdown.start(8, () => {}, timeout);
    countdown.pause();
    countdown.cancel(); // the step unmounts as the flow closes
    jest.advanceTimersByTime(120_000);
    expect(timeout).not.toHaveBeenCalled();
  });
});

describe('what Keep going does', () => {
  const resume = (phase: LivenessPhase, more: Partial<{ broke: boolean; nextHeld: boolean; flashCut: boolean }> = {}) =>
    questionResume({ phase, broke: false, nextHeld: false, flashCut: false, ...more });

  it('restarts the current challenge, the ready pause or the capture', () => {
    expect(resume('challenge')).toBe('restart-challenge');
    expect(resume('positioning')).toBe('restart-ready');
    expect(resume('capturing')).toBe('restart-capture');
  });

  it('moves on to a challenge held while it was up, and runs a cut flash again', () => {
    expect(resume('challenge_passed', { nextHeld: true })).toBe('next-challenge');
    expect(resume('challenge_passed')).toBe('nothing');
    expect(resume('flash', { flashCut: true })).toBe('rerun-flash');
  });

  it('starts the run again after a break seen while it was up, never a failure', () => {
    for (const phase of ['positioning', 'challenge', 'challenge_passed', 'flash', 'capturing'] as const) {
      expect(resume(phase, { broke: true })).toBe('restart-run');
    }
  });

  it('leaves a finished or failed check as it is', () => {
    for (const phase of ['loading', 'complete', 'failed'] as const) {
      expect(resume(phase, { broke: true, nextHeld: true, flashCut: true })).toBe('nothing');
    }
  });
});

describe('the step under the question', () => {
  const hook = read('liveness/useLiveness.ts');

  it("runs its challenge clock on the countdown the question stops", () => {
    expect(hook).not.toMatch(/setInterval\(/);
    expect(hook).toContain('const countdownRef = useRef(new ChallengeCountdown());');
    expect(hook).toMatch(/if \(paused\) \{\s+if \(pausedRef\.current\) return;\s+pausedRef\.current = true;[\s\S]*?countdownRef\.current\.pause\(\);/);
  });

  it('judges no frame while it is up, only watching that the face stays the same', () => {
    expect(hook).toMatch(/if \(pausedRef\.current\) \{\s+if \(data\.faceCount > 1 \|\| continuityRef\.current\.update\(data, Date\.now\(\)\) !== 'same'\) \{\s+brokeWhilePausedRef\.current = true;\s+\}\s+return;/);
    expect(hook).toMatch(/continuityRef\.current\.reportNoFace\(\);\s+if \(pausedRef\.current\) return;/);
  });

  it('holds the next challenge, discards a flash it cut, and says nothing', () => {
    expect(hook).toMatch(/if \(pausedRef\.current\) \{\s+nextHeldRef\.current = true;\s+return;\s+\}\s+startNextChallenge\(\);/);
    expect(hook).toMatch(/if \(flashCutRef\.current\.cut\) \{/);
    expect(hook).toContain('if (!announce || paused || !state.instruction || state.multipleFaces) return;');
    expect(hook).toContain('speakerRef.current?.stop();');
  });

  it('is told by the flow, whose question stays "open" after Leave', () => {
    const step = read('screens/LivenessStep.tsx');
    expect(step).toContain('paused: leaveQuestionOpen,');
    expect(step).toContain('!livenessRef.current.pausedForQuestion()');
    const flow = read('components/VerificationFlow.tsx');
    expect(flow).toContain('<LeaveQuestionOpenContext.Provider value={leaveGuard.open}>');
    const guard = read('components/leaveGuard.tsx');
    expect(guard).toContain('open: asking || leaving,');
    expect(guard).toMatch(/left\.current = true;\s+setLeaving\(true\);/);
  });
});
