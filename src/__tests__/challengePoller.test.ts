import { createChallengePoller, type PollTick } from '../lib/challenge-poller';
import { describeInMonorepo, sharedVectors } from './helpers/monorepo';
import { EMPTY_VECTORS, VECTORS, type EngineVectors } from './helpers/contactEngineRows';
import { createFakeClock } from './helpers/fakeTimers';

// ─── The delivery poll: bounded, chained, one chain at a time ────────────────
//
// The shared `poller.scenarios` (sdk-flutter/test/contact_engine_vectors.json):
// ticks every 3 s after the previous one resolved, at most 10 counted polls
// per code (a restart for the same code keeps the count, one with the budget
// spent reports exhausted at once), a busy tick skipped without counting, and
// a run token so a tick still fetching when the poller stops or restarts
// schedules nothing.

const { poller } = sharedVectors<EngineVectors>(VECTORS, EMPTY_VECTORS);

describeInMonorepo('challenge poller vectors', () => {
  it('uses the shared bounds', () => {
    expect(poller.intervalMs).toBe(3000);
    expect(poller.maxPolls).toBe(10);
  });

  for (const scenario of poller.scenarios) {
    it(scenario.name, async () => {
      const clock = createFakeClock();
      const fetchAt: number[] = [];
      const exhaustedAt: number[] = [];
      let script = [...scenario.ticks];
      const tick = async (): Promise<PollTick> => {
        const next = script.shift() ?? 'stop';
        if (next === 'skip') return 'skip';
        fetchAt.push(clock.now());
        if (scenario.fetchDurationMs) await clock.sleep(scenario.fetchDurationMs);
        return next;
      };
      const p = createChallengePoller({
        tick,
        onExhausted: () => exhaustedAt.push(clock.now()),
        intervalMs: poller.intervalMs,
        maxPolls: poller.maxPolls,
        timers: clock.timers,
      });
      // One budget per code: a restart for the same code keeps the count.
      p.start('code_1');
      const stopAt = scenario.stopAtMs ?? scenario.unmountAtMs;
      if (stopAt !== undefined) clock.timers.set(() => p.stop(), stopAt);
      if (scenario.restartAtMs !== undefined) {
        clock.timers.set(() => {
          script = [...(scenario.ticksAfterRestart ?? [])];
          p.start(scenario.restartFor === 'newCode' ? 'code_2' : 'code_1');
        }, scenario.restartAtMs);
      }
      await clock.advanceTo(60_000);
      expect(fetchAt).toEqual(scenario.fetchAtMs);
      expect(exhaustedAt.length > 0).toBe(scenario.exhausted);
      if (scenario.exhaustedAtMs) expect(exhaustedAt).toEqual(scenario.exhaustedAtMs);
      expect(clock.pending()).toBe(0);
    });
  }
});

describe('challenge poller', () => {
  it('does not poll at once: the send answer is fresh', async () => {
    const clock = createFakeClock();
    const tick = jest.fn(async (): Promise<PollTick> => 'stop');
    createChallengePoller({ tick, onExhausted: () => undefined, timers: clock.timers }).start();
    await clock.advanceTo(2999);
    expect(tick).not.toHaveBeenCalled();
    await clock.advanceTo(3000);
    expect(tick).toHaveBeenCalledTimes(1);
  });

  it('stop() clears the pending timer and reports not running', async () => {
    const clock = createFakeClock();
    const p = createChallengePoller({ tick: async () => 'continue', onExhausted: () => undefined, timers: clock.timers });
    p.start();
    expect(p.running()).toBe(true);
    p.stop();
    expect(p.running()).toBe(false);
    expect(clock.pending()).toBe(0);
  });

  it('a tick that throws counts as a poll and keeps going', async () => {
    const clock = createFakeClock();
    let calls = 0;
    const tick = async (): Promise<PollTick> => {
      calls += 1;
      if (calls === 1) throw new Error('boom');
      return 'stop';
    };
    createChallengePoller({ tick, onExhausted: () => undefined, timers: clock.timers }).start();
    await clock.advanceTo(10_000);
    expect(calls).toBe(2);
  });
});
