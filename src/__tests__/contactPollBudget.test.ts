import { createChallengePoller, type PollTick } from '../lib/challenge-poller';
import { createFakeClock } from './helpers/fakeTimers';
import { createHarness, engineSend } from './helpers/engineHarness';

// ─── One poll budget per code, not per restart (review M5-SEC-03) ────────────
//
// Every send replay, 409 `send_in_progress` or 502 with an open delivery
// restarts the poller. When a restart also reset the count, 20 taps on the
// other-channel link inside Core's replay window meant up to 200 status
// calls. The count now survives a restart for the same code (the key
// `pollBudgetKey`: challenge, code epoch and 409 count); a new code (a resend
// 200, a new challenge) or a 409 `send_in_progress` gets a fresh one (round 3
// decision 2), and a restart with the budget spent ends in `pollExhausted`.

const polls = (calls: Array<{ path: string }>) => calls.filter((c) => c.path === '/contact/challenges').length;

describe('poller budget key', () => {
  it('keeps the count across a restart and exhausts without fetching once spent', async () => {
    const clock = createFakeClock();
    const tick = jest.fn(async (): Promise<PollTick> => 'continue');
    let exhausted = 0;
    const p = createChallengePoller({ tick, onExhausted: () => (exhausted += 1), maxPolls: 3, timers: clock.timers });
    p.start('code_1');
    await clock.advanceBy(6000); // two polls
    p.start('code_1');
    await clock.advanceBy(30_000);
    expect(tick).toHaveBeenCalledTimes(3);
    expect(exhausted).toBe(1);
    p.start('code_1'); // spent: reported at once, no fetch
    await clock.advanceBy(0);
    expect(tick).toHaveBeenCalledTimes(3);
    expect(exhausted).toBe(2);
    expect(p.running()).toBe(false);
    expect(clock.pending()).toBe(0);
  });

  it('a start for a new code resets the count', async () => {
    const clock = createFakeClock();
    const tick = jest.fn(async (): Promise<PollTick> => 'continue');
    const p = createChallengePoller({ tick, onExhausted: () => undefined, maxPolls: 3, timers: clock.timers });
    p.start('code_1');
    await clock.advanceBy(6000);
    p.start('code_2');
    await clock.advanceBy(30_000);
    expect(tick).toHaveBeenCalledTimes(5);
  });
});

describe('driver poll budget', () => {
  it('replayed sends of the same code share one budget of 10 polls', async () => {
    const h = createHarness();
    const unknown = () => engineSend('unknown', '2026-11-17T10:00:30.000Z');
    h.script('/contact/send', unknown(), unknown(), unknown(), unknown(), unknown(), unknown());
    for (let i = 0; i < 40; i += 1) h.script('/contact/challenges', unknown());
    await h.send();
    await h.clock.advanceBy(9000); // three polls
    for (let i = 0; i < 5; i += 1) {
      await h.send(); // the other-channel link, replayed by Core: same challenge, nothing new sent
      await h.clock.advanceBy(3000);
    }
    await h.clock.advanceBy(120_000);
    expect(polls(h.calls)).toBe(10);
    expect(h.clock.pending()).toBe(0);
  });

  it('a resend 200 is a new code with a fresh budget', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('unknown', '2026-11-17T09:59:00.000Z'));
    for (let i = 0; i < 30; i += 1) h.script('/contact/challenges', engineSend('unknown', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/resend', engineSend('pending', '2026-11-17T10:05:30.000Z'));
    await h.send();
    await h.clock.advanceBy(60_000);
    expect(polls(h.calls)).toBe(10);
    await h.driver.resend();
    await h.clock.advanceBy(60_000);
    expect(polls(h.calls)).toBe(20);
  });

  it('a 409 send_in_progress after the budget is spent is followed under a fresh budget (decision 2)', async () => {
    // Round 3 decision 2 (review M5-QA2-04): the budget key counts the 409s,
    // so a resend still in flight at Core is always followed. Each 409 needs
    // a tap, and taps are gated by busy and Core's cooldown, so this is bounded.
    const h = createHarness();
    h.script('/contact/send', engineSend('pending', '2026-11-17T09:59:00.000Z'));
    for (let i = 0; i < 30; i += 1) h.script('/contact/challenges', engineSend('pending', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/resend', { status: 409, body: { error: 'send_in_progress' } });
    await h.send();
    await h.clock.advanceBy(60_000);
    expect(polls(h.calls)).toBe(10);
    expect(h.driver.view().delivery).toBe('unknown');
    await h.driver.resend();
    expect(h.driver.view()).toMatchObject({ resend: 'busy', delivery: 'pending' });
    await h.clock.advanceBy(2999);
    expect(polls(h.calls)).toBe(10);
    expect(h.driver.view()).toMatchObject({ resend: 'busy', delivery: 'pending' });
    await h.clock.advanceBy(1); // +3 s: the first poll of the fresh budget
    expect(polls(h.calls)).toBe(11);
    await h.clock.advanceBy(27_000);
    expect(polls(h.calls)).toBe(20);
    await h.clock.advanceBy(60_000);
    expect(polls(h.calls)).toBe(20);
    expect(h.driver.view()).toMatchObject({ delivery: 'unknown', resend: 'ready' });
    expect(h.clock.pending()).toBe(0);
  });
});
