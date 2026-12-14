import { defaultText } from '../i18n/translate';
import { createHarness, engineSend } from './helpers/engineHarness';

// ─── The status poll cap, round 9 ────────────────────────────────────────────
//
// A call dropped at a disposal is never why a delivered code reads "not
// confirmed" (QA8-01); a replayed send while a call is out counts that call,
// so replays buy no polls (QA8-02); a send or resend answer that ends the
// session stops the poll (QA8-04).

const LATER = '2026-11-17T10:00:30.000Z';
const EARLIER = '2026-11-17T09:59:00.000Z';
const statusCalls = (calls: Array<{ path: string; body?: unknown }>) => calls.filter((c) => c.path === '/contact/challenges');
const polls = (calls: Array<{ path: string }>) => statusCalls(calls).length;

describe('the last budgeted call dropped at a disposal (QA8-01)', () => {
  it('9 polls used, call 10 out at the disposal, Core says accepted: resume makes one more call, which reads accepted', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('pending', LATER));
    for (let i = 0; i < 9; i += 1) h.script('/contact/challenges', engineSend('pending', LATER));
    await h.send();
    await h.clock.advanceBy(27_000);
    expect(polls(h.calls)).toBe(9);
    // The dropped call 10 takes one accepted reply, the extra call the other.
    h.script('/contact/challenges', engineSend('accepted', LATER), engineSend('accepted', LATER));
    const release = h.hold('/contact/challenges');
    await h.clock.advanceBy(3000); // call 10 is out
    h.driver.dispose();
    h.driver.resume();
    release();
    await h.clock.advanceBy(0);
    expect(h.driver.view().delivery).toBe('pending');
    await h.clock.advanceBy(600_000);
    expect(polls(h.calls)).toBe(11);
    expect(h.driver.view().delivery).toBe('accepted');
    // Ten minutes in, the code has expired: the only line is that one (owner, 2026-12-10).
    expect(defaultText(h.driver.view().statusKey!)).toBe('This code has expired. Send a new one.');
  });
});

describe('a replayed send while a status call is out (QA8-02)', () => {
  it('30 replayed sends, each with a call out, send 11 status calls on one code (the cap and one extra)', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('pending', LATER));
    for (let i = 0; i < 100; i += 1) h.script('/contact/challenges', engineSend('pending', LATER));
    await h.send();
    for (let i = 0; i < 30; i += 1) {
      const release = h.hold('/contact/challenges');
      await h.clock.advanceBy(3000);
      h.script('/contact/send', engineSend('pending', LATER));
      await h.send();
      release();
      await h.clock.advanceBy(0);
    }
    await h.clock.advanceBy(600_000);
    expect(polls(h.calls)).toBe(11);
    expect(h.driver.view().delivery).toBe('unknown');
  });

  it('a send for a new code while a call is out gives the new code its full ten', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('pending', LATER), engineSend('pending', LATER, 'chal_2'));
    h.script('/contact/challenges', engineSend('pending', LATER));
    for (let i = 0; i < 20; i += 1) h.script('/contact/challenges', engineSend('pending', LATER, 'chal_2'));
    await h.send();
    const release = h.hold('/contact/challenges');
    await h.clock.advanceBy(3000); // chal_1's call is out
    await h.send();
    release();
    await h.clock.advanceBy(600_000);
    const forNewCode = statusCalls(h.calls).filter((c) => (c.body as { challengeId: string }).challengeId === 'chal_2');
    expect(forNewCode).toHaveLength(10);
  });
});

describe('an answer that ends the session stops the poll (QA8-04)', () => {
  const declined = { status: 409, body: { error: 'session_declined', message: 'Declined' } };

  it('a send answer', async () => {
    const h = createHarness({ endsSession: () => true });
    h.script('/contact/send', engineSend('pending', LATER), declined);
    for (let i = 0; i < 20; i += 1) h.script('/contact/challenges', engineSend('pending', LATER));
    await h.send();
    await h.clock.advanceBy(4000);
    await h.send();
    await h.clock.advanceBy(600_000);
    expect(polls(h.calls)).toBe(1);
  });

  it('a resend answer', async () => {
    const h = createHarness({ endsSession: () => true });
    h.script('/contact/send', engineSend('pending', EARLIER));
    h.script('/contact/resend', declined);
    for (let i = 0; i < 20; i += 1) h.script('/contact/challenges', engineSend('pending', EARLIER));
    await h.send();
    await h.clock.advanceBy(4000);
    await h.driver.resend();
    expect(h.calls.map((c) => c.path)).toContain('/contact/resend');
    await h.clock.advanceBy(600_000);
    expect(polls(h.calls)).toBe(1);
  });
});
