import { createChallengePoller, MAX_CONSECUTIVE_POLL_SKIPS, type PollTick } from '../lib/challenge-poller';
import { createFakeClock } from './helpers/fakeTimers';

// ─── A poll that keeps skipping is bounded (round 5 decision 5, M5-SEC5-03) ───
//
// A skip (a send, resend or check is out) reschedules without counting, but
// only MAX_CONSECUTIVE_POLL_SKIPS in a row: the next one counts as a used
// poll, so a request that never answers cannot hold the chain for ever.

const scripted = (results: PollTick[]) => {
  const queue = [...results];
  return jest.fn(async (): Promise<PollTick> => queue.shift() ?? 'skip');
};

describe('consecutive skips', () => {
  it('the constant is 5', () => {
    expect(MAX_CONSECUTIVE_POLL_SKIPS).toBe(5);
  });

  it('five skips reschedule for free; the sixth counts as a used poll', async () => {
    const clock = createFakeClock();
    const tick = scripted([]);
    let exhausted = 0;
    const p = createChallengePoller({ tick, onExhausted: () => (exhausted += 1), maxPolls: 2, timers: clock.timers });
    p.start('code_1');
    await clock.advanceBy(3000 * 5);
    expect(tick).toHaveBeenCalledTimes(5);
    expect(exhausted).toBe(0);
    await clock.advanceBy(3000); // the 6th skip is poll 1 of 2
    expect(tick).toHaveBeenCalledTimes(6);
    expect(exhausted).toBe(0);
    await clock.advanceBy(3000 * 5); // five free skips again
    expect(exhausted).toBe(0);
    await clock.advanceBy(3000); // the 12th skip is poll 2 of 2
    expect(tick).toHaveBeenCalledTimes(12);
    expect(exhausted).toBe(1);
    expect(p.running()).toBe(false);
    expect(clock.pending()).toBe(0);
  });

  it('a tick that does not skip resets the run of skips', async () => {
    const clock = createFakeClock();
    const tick = scripted(['skip', 'skip', 'skip', 'skip', 'skip', 'continue', 'skip', 'skip', 'skip', 'skip', 'skip']);
    let exhausted = 0;
    const p = createChallengePoller({ tick, onExhausted: () => (exhausted += 1), maxPolls: 2, timers: clock.timers });
    p.start('code_1');
    await clock.advanceBy(3000 * 11);
    // 5 skips, 1 poll, 5 skips: the count is 1 and the chain is still going.
    expect(tick).toHaveBeenCalledTimes(11);
    expect(exhausted).toBe(0);
    expect(p.running()).toBe(true);
  });

  it('the run of skips survives a restart for the same code and starts again for a new one', async () => {
    const clock = createFakeClock();
    const tick = scripted([]);
    let exhausted = 0;
    const p = createChallengePoller({ tick, onExhausted: () => (exhausted += 1), maxPolls: 1, timers: clock.timers });
    p.start('code_1');
    await clock.advanceBy(3000 * 3);
    p.start('code_2'); // a new code: three free skips again, not the sixth
    await clock.advanceBy(3000 * 3);
    expect(exhausted).toBe(0);
    p.start('code_2'); // the same code: the run goes on, so the sixth skip is the poll
    await clock.advanceBy(3000 * 3);
    expect(exhausted).toBe(1);
  });
});
