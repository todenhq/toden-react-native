import { SEND_BODY, createHarness, engineSend } from './helpers/engineHarness';

// ─── One code request at a time (review M5-SEC-02) ───────────────────────────
//
// A fresh /contact/send (the "Send by {channel} instead" link, a double tap on
// "Send a new code") must never run beside a resend that is in flight or
// waiting on its automatic retry: at a replay-bucket boundary that is two paid
// messages, and the resend's answer is then dropped without a word. The
// driver refuses the send, reports busy through the 1 s retry gap, and the
// retry itself waits while the step has a check out.

const paths = (calls: Array<{ path: string }>) => calls.map((c) => c.path);
const resendIds = (calls: Array<{ path: string; body?: unknown }>) =>
  calls.filter((c) => c.path === '/contact/resend').map((c) => (c.body as { clientRequestId: string }).clientRequestId);

describe('a send beside a resend', () => {
  it('is refused while the resend is in flight: one network call, not two', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('failed', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/resend', engineSend('accepted', '2026-11-17T10:00:30.000Z'));
    await h.send();
    const release = h.hold('/contact/resend');
    const resend = h.driver.resend();
    expect(h.driver.busy()).toBe(true);
    expect(await h.driver.send(SEND_BODY)).toBeNull();
    release();
    await resend;
    expect(paths(h.calls)).toEqual(['/contact/send', '/contact/resend']);
    expect(h.driver.view()).toMatchObject({ challengeId: 'chal_1', delivery: 'accepted', primary: 'verify' });
  });

  it('is refused in the 1 s gap before the automatic retry, which reports busy', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('failed', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/resend', null, engineSend('accepted', '2026-11-17T10:00:30.000Z'));
    await h.send();
    await h.driver.resend(); // nothing came back: the same id goes again after 1 s
    expect(h.driver.busy()).toBe(true);
    expect(await h.driver.send(SEND_BODY)).toBeNull();
    await h.clock.advanceBy(1000);
    expect(paths(h.calls)).toEqual(['/contact/send', '/contact/resend', '/contact/resend']);
    expect(h.driver.busy()).toBe(false);
  });

  it('goes ahead once the resend has its answer', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('failed', '2026-11-17T09:59:00.000Z'), engineSend('accepted', null, 'chal_2'));
    h.script('/contact/resend', { status: 429, body: { error: 'resend_paused' } });
    await h.send();
    await h.driver.resend();
    expect(await h.driver.send(SEND_BODY)).not.toBeNull();
    expect(h.driver.view().challengeId).toBe('chal_2');
  });
});

describe('the automatic retry', () => {
  it('waits while the step has a check out, then goes with the same id', async () => {
    let checking = false;
    const h = createHarness({ stepBusy: () => checking });
    h.script('/contact/send', engineSend('failed', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/resend', null, engineSend('accepted', '2026-11-17T10:00:30.000Z'));
    await h.send();
    await h.driver.resend();
    checking = true; // a code typed in the gap went to /contact/check
    await h.clock.advanceBy(1000);
    expect(resendIds(h.calls)).toHaveLength(1);
    expect(h.driver.busy()).toBe(true);
    checking = false;
    await h.clock.advanceBy(1000);
    expect(resendIds(h.calls)).toHaveLength(2);
    expect(new Set(resendIds(h.calls)).size).toBe(1);
    expect(h.driver.view().delivery).toBe('accepted');
  });

  it('is cancelled by dispose while it waits on a check', async () => {
    let checking = false;
    const h = createHarness({ stepBusy: () => checking });
    h.script('/contact/send', engineSend('failed', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/resend', null);
    await h.send();
    await h.driver.resend();
    checking = true;
    await h.clock.advanceBy(3000);
    h.driver.dispose();
    expect(h.clock.pending()).toBe(0);
    expect(resendIds(h.calls)).toHaveLength(1);
  });
});
