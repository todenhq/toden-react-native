import { SEND_BODY, createHarness, engineSend, legacySend } from './helpers/engineHarness';

// ─── The engine driver end to end against a scripted Core ────────────────────
//
// What the contact step's hook does with each answer: the fallback to
// today's send on 404 `feature_unavailable`, a 503 that keeps the challenge
// and the typed code, the clientRequestId reused only when Core never
// answered, bounded polling, stale answers dropped, and the used-up primary
// running the resend. Design M5 2.3, 4.1, 4.2.

const ids = () => {
  let n = 0;
  return () => `req_tap_${String(++n).padStart(4, '0')}`;
};
const resendIds = (calls: Array<{ path: string; body?: unknown }>) =>
  calls.filter((c) => c.path === '/contact/resend').map((c) => (c.body as { clientRequestId: string }).clientRequestId);

describe('resend fallbacks', () => {
  it('404 feature_unavailable falls back to today\'s send, same body, in the same tap', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'), legacySend('chal_2'));
    h.script('/contact/resend', { status: 404, body: { error: 'feature_unavailable' } });
    await h.send();
    const clearsBefore = h.clears;
    await h.driver.resend();
    await h.settle();
    expect(h.clears).toBe(clearsBefore + 1); // only the fallback's own answer clears the field
    expect(h.calls.map((c) => c.path)).toEqual(['/contact/send', '/contact/resend', '/contact/send']);
    expect(h.calls[2]!.body).toEqual(SEND_BODY);
    expect(h.driver.view()).toMatchObject({ mode: 'legacy', challengeId: 'chal_2', resendTap: 'legacySend' });
  });

  it('410 challenge_expired starts a fresh send in the same tap', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'), engineSend('accepted', null, 'chal_2'));
    h.script('/contact/resend', { status: 410, body: { error: 'challenge_expired' } });
    await h.send();
    await h.driver.resend();
    await h.settle();
    expect(h.calls.map((c) => c.path)).toEqual(['/contact/send', '/contact/resend', '/contact/send']);
    expect(h.driver.view()).toMatchObject({ mode: 'engine', challengeId: 'chal_2', primary: 'verify' });
  });

  it('503 keeps the challenge and the typed code, shows the server message, then allows a new id', async () => {
    const h = createHarness({ mint: ids() });
    h.script('/contact/send', engineSend('failed', '2026-11-17T09:59:00.000Z'));
    h.script(
      '/contact/resend',
      { status: 503, body: { error: 'engine_unavailable', message: 'Back in a moment.' }, headers: { 'retry-after': '5' } },
      engineSend('accepted', '2026-11-17T10:00:35.000Z'),
    );
    await h.send();
    const clears = h.clears;
    await h.driver.resend();
    expect(h.clears).toBe(clears);
    expect(h.alerts.at(-1)).toBe('Back in a moment.');
    expect(h.driver.view()).toMatchObject({ challengeId: 'chal_1', resend: 'retryWait', resendSeconds: 5, codeField: 'enabled' });
    await h.driver.resend(); // still waiting: nothing is sent
    expect(resendIds(h.calls)).toEqual(['req_tap_0001']);
    await h.clock.advanceBy(5000);
    await h.driver.resend();
    expect(resendIds(h.calls)).toEqual(['req_tap_0001', 'req_tap_0002']);
    expect(h.clears).toBe(clears + 1);
  });
});

describe('clientRequestId', () => {
  it('is reused on the automatic retry and the next tap while Core never answered, and cleared by an answer', async () => {
    const h = createHarness({ mint: ids() });
    h.script('/contact/send', engineSend('failed', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/resend', null, null, { status: 500, body: {} }, engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/resend', { status: 429, body: { error: 'resend_too_soon' } });
    await h.send();
    await h.driver.resend(); // no answer: retried once after 1 s
    expect(h.driver.view().resend).toBe('busy');
    await h.clock.advanceBy(1000);
    expect(h.alerts.at(-1)).toBe('Network error. Check your connection and try again.');
    expect(h.driver.view().resendTap).toBe('resendSameId');
    await h.driver.resend(); // a gateway page: retried with the same id
    await h.clock.advanceBy(1000);
    expect(resendIds(h.calls)).toEqual(['req_tap_0001', 'req_tap_0001', 'req_tap_0001', 'req_tap_0001']);
    await h.driver.resend(); // Core answered (200): the id is spent
    await h.driver.resend();
    expect(resendIds(h.calls).at(-1)).toBe('req_tap_0002');
  });
});

describe('polling', () => {
  it('polls every 3 s at most 10 times while pending, then reads unknown', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('pending', '2026-11-17T10:00:30.000Z'));
    for (let i = 0; i < 12; i += 1) h.script('/contact/challenges', engineSend('pending', '2026-11-17T10:00:30.000Z'));
    await h.send();
    await h.clock.advanceBy(2999);
    expect(h.calls.filter((c) => c.path === '/contact/challenges')).toHaveLength(0);
    await h.clock.advanceBy(60_000);
    expect(h.calls.filter((c) => c.path === '/contact/challenges')).toHaveLength(10);
    expect(h.driver.view().delivery).toBe('unknown');
    expect(h.clock.pending()).toBe(0);
  });

  it('stops at a terminal status and on dispose', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('pending', null));
    h.script('/contact/challenges', engineSend('pending', null), engineSend('accepted', null));
    await h.send();
    await h.clock.advanceBy(6000);
    expect(h.driver.view().delivery).toBe('accepted');
    expect(h.clock.pending()).toBe(0);
    const g = createHarness();
    g.script('/contact/send', engineSend('pending', null));
    await g.send();
    g.driver.dispose();
    expect(g.clock.pending()).toBe(0);
  });

  it('a status answer requested before a resend tap is dropped', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('pending', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/resend', engineSend('pending', '2026-11-17T10:00:30.000Z'));
    h.script('/contact/challenges', engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    await h.send();
    const release = h.hold('/contact/challenges');
    await h.clock.advanceBy(3000); // the poll is in flight...
    expect(h.calls.at(-1)!.path).toBe('/contact/challenges');
    await h.driver.resend(); // ...a resend tap bumps the generation
    release();
    await h.settle();
    expect(h.driver.view().delivery).toBe('pending');
  });
});

describe('engine states the step renders', () => {
  it('resendAvailableAt null: no resend control, no countdown, nothing ticking', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('accepted', null));
    await h.send();
    expect(h.driver.view()).toMatchObject({ resend: 'hidden', resendSeconds: null, resendTap: 'none' });
    expect(h.clock.pending()).toBe(0);
  });

  it('a used-up code with resend ready posts /contact/resend, not /contact/send', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('accepted', undefined));
    h.script('/contact/resend', engineSend('accepted', '2026-11-17T10:00:30.000Z'));
    await h.send();
    h.driver.codeUsedUp();
    expect(h.driver.view()).toMatchObject({ primary: 'resendNew', codeField: 'disabled', resendTap: 'resend' });
    await h.driver.resend();
    expect(h.calls.map((c) => c.path)).toEqual(['/contact/send', '/contact/resend']);
    expect(h.driver.view()).toMatchObject({ primary: 'verify', codeField: 'enabled' });
  });

  it('refuses a send while a resend is out, so the resend answer is never orphaned (M5-SEC-02)', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('failed', '2026-11-17T09:59:00.000Z'), engineSend('accepted', null, 'chal_2'));
    h.script('/contact/resend', { status: 429, body: { error: 'resend_paused' } });
    await h.send();
    const release = h.hold('/contact/resend');
    const resend = h.driver.resend();
    await h.send(); // tapped while the resend is still out: refused, nothing sent
    release();
    await resend;
    expect(h.calls.map((c) => c.path)).toEqual(['/contact/send', '/contact/resend']);
    expect(h.driver.view()).toMatchObject({ challengeId: 'chal_1', resend: 'hidden' });
    expect(h.driver.state().block).toBe('paused');
  });
});
