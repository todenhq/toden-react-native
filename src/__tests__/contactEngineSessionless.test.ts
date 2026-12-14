import { createHarness, engineSend, legacySend, type Reply } from './helpers/engineHarness';
import { getStepLog, recordStep, resetStepLog } from '../lib/step-log';

// ─── A sessionless code's bearer (4.9.0, Core PR #873) ────────────────────────
//
// Core answers the sessionless send that creates a phone code with
// `resendToken` and no `delivery`. The step enters the engine as a session's
// step does, sends the bearer as `resendToken` on a resend (with the length
// its send asked for) and in `X-Toden-Challenge-Token` on a status read, keeps
// it through Core's repeat of the send, drops it on any other send and on a
// fallback to today's send, and never writes it anywhere but those requests.

const TOKEN = 'rt_Q2hhbGxlbmdlQmVhcmVyMDE';
const OTHER = 'rt_U2Vjb25kQmVhcmVyVG9rZW4';

const sessionless = (challengeId = 'chal_1', token: string | null = TOKEN): Reply => ({
  status: 200,
  body: {
    challengeId, expiresAt: '2026-11-17T10:10:00.000Z', deliveryChannel: 'whatsapp', codeLength: 6,
    ...(token ? { resendToken: token } : {}),
  },
});
const statusReads = (h: ReturnType<typeof createHarness>) =>
  h.calls.filter((c) => c.path === '/contact/challenges').map((c) => c.body as Record<string, unknown>);
const resends = (h: ReturnType<typeof createHarness>) =>
  h.calls.filter((c) => c.path === '/contact/resend').map((c) => c.body as Record<string, unknown>);

describe('a sessionless code\'s bearer', () => {
  it('enters the engine, reads delivery with the bearer, and resends and switches to SMS with it', async () => {
    const h = createHarness({ sessionId: null, mint: () => 'req_tap_0001' });
    h.script('/contact/send', sessionless());
    h.script('/contact/challenges', engineSend('accepted', '2026-11-17T10:00:00.000Z'));
    h.script('/contact/resend', engineSend('pending', '2026-11-17T10:01:00.000Z'));
    await h.send();
    expect([h.driver.view().mode, h.driver.view().delivery, h.driver.view().resend]).toEqual(['engine', 'pending', 'busy']);
    await h.clock.advanceBy(3000);
    expect(statusReads(h)).toEqual([{ challengeId: 'chal_1', sessionId: undefined, challengeToken: TOKEN }]);
    await h.driver.resend('sms');
    expect(resends(h)).toEqual([
      { challengeId: 'chal_1', clientRequestId: 'req_tap_0001', switchTo: 'sms', resendToken: TOKEN, codeLength: 6 },
    ]);
    expect(JSON.stringify(h.driver.state())).not.toContain(TOKEN);
  });

  it('is never written to the console, the step log or the alert', async () => {
    resetStepLog();
    recordStep('phone-verification');
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => jest.spyOn(console, m).mockImplementation(() => undefined));
    const h = createHarness({ sessionId: null });
    h.script('/contact/send', sessionless());
    h.script('/contact/challenges', engineSend('pending', '2026-11-17T10:00:00.000Z'), engineSend('accepted', '2026-11-17T10:00:00.000Z'));
    h.script('/contact/resend', { status: 429, body: { error: 'resend_too_soon' } }, engineSend('pending', '2026-11-17T10:01:00.000Z'));
    await h.send();
    await h.clock.advanceBy(6000);
    await h.driver.resend();
    await h.clock.advanceBy(10_000);
    await h.driver.resend();
    expect(resends(h).every((b) => b.resendToken === TOKEN)).toBe(true);
    const written = [...spies.flatMap((spy) => spy.mock.calls), h.alerts, h.driver.state(), h.driver.view(), getStepLog()];
    expect(JSON.stringify(written)).not.toContain(TOKEN);
    spies.forEach((spy) => spy.mockRestore());
  });

  it('is kept through Core\'s repeat of the send, which hands out none', async () => {
    const h = createHarness({ sessionId: null });
    h.script('/contact/send', sessionless(), sessionless('chal_1', null));
    h.script('/contact/challenges', engineSend('pending', '2026-11-17T10:00:00.000Z'), engineSend('accepted', '2026-11-17T10:00:00.000Z'));
    await h.send();
    await h.send();
    expect(h.driver.view().mode).toBe('engine');
    await h.clock.advanceBy(6000);
    expect(statusReads(h).map((b) => b.challengeToken)).toEqual([TOKEN, TOKEN]);
  });

  it('is replaced by a new bearer and dropped by a send for another code', async () => {
    const h = createHarness({ sessionId: null });
    h.script('/contact/send', sessionless(), sessionless('chal_1', OTHER), legacySend('chal_2'));
    h.script('/contact/challenges', engineSend('accepted', '2026-11-17T10:00:00.000Z'));
    await h.send();
    await h.send();
    await h.clock.advanceBy(3000);
    await h.send();
    expect(h.driver.view().mode).toBe('legacy');
    await h.driver.resend();
    await h.clock.advanceBy(60_000);
    expect(statusReads(h).map((b) => b.challengeToken)).toEqual([OTHER]);
    expect(resends(h)).toEqual([]);
  });

  it('a refused bearer (404): the status read stops quietly, the resend falls back to today\'s send and drops it', async () => {
    const h = createHarness({ sessionId: null });
    h.script('/contact/send', sessionless(), sessionless('chal_1', null));
    h.script('/contact/challenges', { status: 404, body: { error: 'feature_unavailable' } });
    h.script('/contact/resend', { status: 404, body: { error: 'feature_unavailable' } });
    await h.send();
    await h.clock.advanceBy(3000);
    expect([h.driver.view().delivery, h.driver.view().resend, h.alerts.filter(Boolean)]).toEqual(['unknown', 'ready', []]);
    await h.driver.resend();
    await h.settle();
    expect(h.calls.map((c) => c.path)).toEqual(['/contact/send', '/contact/challenges', '/contact/resend', '/contact/send']);
    expect(resends(h)[0]!.resendToken).toBe(TOKEN);
    expect(h.driver.view().mode).toBe('legacy');
    await h.clock.advanceBy(60_000);
    expect(h.calls).toHaveLength(4);
  });

  it('is never sent by a flow with a session', async () => {
    const h = createHarness({ mint: () => 'req_tap_0001' });
    h.script('/contact/send', engineSend('failed', '2026-11-17T10:00:00.000Z'));
    h.script('/contact/resend', engineSend('pending', '2026-11-17T10:01:00.000Z'));
    h.script('/contact/challenges', engineSend('accepted', '2026-11-17T10:01:00.000Z'));
    await h.send();
    await h.driver.resend();
    await h.clock.advanceBy(3000);
    expect(resends(h)).toEqual([{ challengeId: 'chal_1', sessionId: 'sess_1', clientRequestId: 'req_tap_0001' }]);
    expect(statusReads(h)).toEqual([{ challengeId: 'chal_1', sessionId: 'sess_1' }]);
  });
});
