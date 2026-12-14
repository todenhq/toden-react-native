import { readFileSync } from 'fs';
import { resolve } from 'path';

import { SEND_BODY, createHarness, legacySend } from './helpers/engineHarness';

// ─── Flag-OFF Core: 4.9.0 behaves as 4.5.0 (design M5 2.2) ────────────────────
//
// Against a Core that never sends `delivery`, the step makes exactly the
// requests 4.5.0 made: the send, the Resend link as a second identical
// `/contact/send`, and the checks (which the engine never touches). No
// `/contact/resend`, no status poll, no status line and no countdown.
// jest here has no renderer, so the parity is driven through the engine the
// hook binds, and the hook's own use of it is pinned from its source.

const read = (rel: string) => readFileSync(resolve(__dirname, '..', rel), 'utf8');

describe('flag-off parity', () => {
  it('send, Resend, send: the same two /contact/send bodies and nothing engine-side', async () => {
    const h = createHarness();
    h.script('/contact/send', legacySend('chal_1'), legacySend('chal_2'));
    await h.send();
    const first = h.driver.view();
    expect(first).toMatchObject({
      mode: 'legacy',
      statusKey: null,
      delivery: null,
      resend: 'legacy',
      resendSeconds: null,
      resendTap: 'legacySend',
      primary: 'verify',
    });
    // The engine's own resend does nothing in legacy mode: the link runs today's send.
    await h.driver.resend();
    await h.send();
    await h.clock.advanceBy(60_000);
    expect(h.calls).toEqual([
      { path: '/contact/send', body: SEND_BODY },
      { path: '/contact/send', body: SEND_BODY },
    ]);
    expect(h.driver.view()).toMatchObject({ mode: 'legacy', challengeId: 'chal_2' });
    expect(h.clock.pending()).toBe(0);
  });

  it('a legacy send refusal keeps today\'s words', async () => {
    const h = createHarness();
    h.script('/contact/send', { status: 429, body: { error: 'send_rate_limited' } });
    await h.send();
    expect(h.alerts).toEqual(["We can't send a code right now. Please wait a moment and try again."]);
  });

  it('the step renders the engine panel only in engine mode and keeps today\'s link otherwise', () => {
    const step = read('screens/ContactVerificationStep.tsx');
    expect(step).toMatch(/engine=\{flow\.engineMode \? /);
    const code = read('screens/ContactCodeStep.tsx');
    // Legacy JSX unchanged: the static expiry line, the plain Resend and the switch link.
    expect(code).toContain("t('contact.code.expiresSoon')");
    expect(code).toContain("{t('contact.code.resend')}");
    expect(code).toContain('SEND_CODE_ON_WHATSAPP');
  });

  // The hook's wiring (the lock, the check, the primary, the engine's own
  // send) is plain code now, pinned by behaviour in contactCodeFlow.test.ts
  // (review M5-QA3-02: mutants R4b, R4c, R7b, R7c, R16, R22), not by source.

  it('the legacy Resend link and the used-up primary both run the step send (today\'s /contact/send)', () => {
    const flow = read('screens/useContactCodeFlow.ts');
    expect(flow).toContain('engine.send(');
    expect(flow).toContain('contactSendBody(');
    expect(flow).not.toMatch(/contactResend|contactChallengeStatus/);
  });
});
