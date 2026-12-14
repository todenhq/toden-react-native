import { VerificationApiError } from '../services/api';
import type { HookRunner } from './helpers/hookRunner';
import type { ContactCodeFlow } from '../screens/useContactCodeFlow';
import { engineSend, legacySend, type Reply } from './helpers/engineHarness';

// ─── The WhatsApp choice through useContactCodeFlow ─────────────────────────
//
// The real hook under the minimal hook runner, as contactCodeFlowHook.test.ts
// runs it: WhatsApp the default whenever Core serves its sender (user
// decision 2026-12-13), the channels for the number's dial-code country, the
// opt-in on a WhatsApp send (the press of "Send code on WhatsApp" is the
// consent) and none on SMS, the channel Core says carried the code, and
// "Text me instead" after WhatsApp.

const mockApi = { calls: [] as string[], bodies: [] as unknown[], resends: [] as unknown[], replies: new Map<string, Reply[]>(), held: new Map<string, Promise<void>>() };
const mockPhone: { current: Record<string, unknown> } = { current: {} };
const mockServedName: { current: string | undefined } = { current: undefined };
const mockHostName: { current: string | undefined } = { current: undefined };
const mockStore = {
  getState: () => ({
    api: mockFakeApi(),
    setContactDestination: () => undefined,
    setContactChallenge: () => undefined,
    setContactVerified: () => undefined,
    markDeclined: () => undefined,
    contact: {},
  }),
};
function mockFakeApi() {
  const next = async (path: string) => {
    mockApi.calls.push(path);
    await mockApi.held.get(path);
    const reply = mockApi.replies.get(path)!.shift()!;
    if (reply === null) throw new TypeError('Network request failed');
    return reply;
  };
  const clock = () => ({ date: null, retryAfter: null, receivedAtMs: Date.now() });
  const refusal = (r: NonNullable<Reply>) =>
    new VerificationApiError('refused', r.status, typeof r.body?.error === 'string' ? r.body.error : undefined, r.body ?? {});
  return {
    async contactSendTimed(body: unknown) {
      mockApi.bodies.push(body);
      const r = (await next('/contact/send'))!;
      if (r.status >= 300) throw refusal(r);
      return { status: r.status, body: r.body, clock: clock() };
    },
    async contactResend(body: unknown) {
      mockApi.resends.push(body);
      const r = (await next('/contact/resend'))!;
      return { kind: 'http', status: r.status, body: r.body, clock: clock(), error: r.status < 300 ? null : refusal(r) };
    },
    async contactChallengeStatus() {
      const r = mockApi.replies.get('/contact/challenges')?.shift();
      return r ? { kind: 'http', status: r.status, body: r.body, clock: clock(), error: null } : { kind: 'transport', clock: clock(), error: new TypeError('offline') };
    },
    async contactCheck() {
      const r = (await next('/contact/check'))!;
      if (r.status >= 300) throw refusal(r);
      return { token: 'proof_1' };
    },
  };
}
jest.mock('react-native', () => ({ Platform: { OS: 'android' }, AccessibilityInfo: { announceForAccessibility: () => undefined } })
);
jest.mock('react', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHookRunner } = jest.requireActual('./helpers/hookRunner') as typeof import('./helpers/hookRunner');
  const runner = createHookRunner();
  return { ...(jest.requireActual('react') as object), __runner: runner, useRef: runner.useRef, useState: runner.useState, useReducer: runner.useReducer, useEffect: runner.useEffect, useCallback: <T>(fn: T) => fn };
});
jest.mock('../components/runtime', () => ({
  useVerificationConfig: () => ({
    phoneVerification: { codeLength: 6, ...mockPhone.current },
    language: 'en',
    appearance: mockHostName.current ? { companyName: mockHostName.current } : undefined,
  }),
  useEffectiveCountry: () => 'NG',
  useVerificationStore: () => mockStore,
  useFlowState: (pick: (s: unknown) => unknown) =>
    pick({ contact: { phoneNumber: '+2348012345678' }, sessionId: 'sess_1', serverConfig: { branding: { companyName: mockServedName.current } } }),
}));
jest.mock('../i18n/useText', () => ({
  useText: () => (jest.requireActual('../i18n/translate') as typeof import('../i18n/translate')).defaultText,
}));
const mockAdvanced = { count: 0 };
jest.mock('../screens/useContactAdvance', () => ({ useContactAdvance: () => ({ recovery: false, advance: () => (mockAdvanced.count += 1) }) }));

/* eslint-disable @typescript-eslint/no-require-imports */
const runner = (require('react') as { __runner: HookRunner }).__runner;
const { useContactCodeFlow } = require('../screens/useContactCodeFlow') as typeof import('../screens/useContactCodeFlow');
/* eslint-enable @typescript-eslint/no-require-imports */

const render = (): ContactCodeFlow => runner.render(() => useContactCodeFlow('phone'));
const flush = async () => {
  for (let i = 0; i < 30; i += 1) await Promise.resolve();
};
const script = (path: string, ...replies: Reply[]) => mockApi.replies.set(path, [...(mockApi.replies.get(path) ?? []), ...replies]);
const sentBy = (channel: string, challengeId = 'chal_1'): Reply => {
  const reply = legacySend(challengeId)!;
  return { ...reply, body: { ...reply.body, deliveryChannel: channel } };
};
const lastBody = () => mockApi.bodies.at(-1) as Record<string, unknown>;
/** An engine-mode send or resend answer (`delivery` present), its resend ready now. */
const engineBy = (channel: string, challengeId = 'chal_1'): Reply => ({
  status: 200,
  body: {
    challengeId,
    expiresAt: '2026-12-08T10:10:00.000Z',
    deliveryChannel: channel,
    codeLength: 6,
    delivery: { status: 'accepted', sendCount: 1, resendAvailableAt: '2026-12-08T09:59:00.000Z' },
  },
});
const START = Date.parse('2026-12-08T10:00:00.000Z');

beforeEach(() => {
  jest.useFakeTimers({ now: START });
  runner.reset();
  Object.assign(mockApi, { calls: [], bodies: [], resends: [], replies: new Map(), held: new Map() });
  mockPhone.current = {};
  mockServedName.current = 'Acme Bank';
  mockHostName.current = undefined;
  mockAdvanced.count = 0;
});
afterEach(() => {
  runner.unmount();
  jest.useRealTimers();
});

describe('the WhatsApp choice', () => {
  it('is not offered for SMS only', async () => {
    const flow = render();
    expect([flow.via, flow.whatsappChoice, flow.otherChannel, flow.offeredChannels]).toEqual(['sms', false, null, ['sms']]);
    script('/contact/send', legacySend());
    await flow.send();
    expect(lastBody()).not.toHaveProperty('consent');
  });

  it('starts on WhatsApp when Core serves its sender, WhatsApp first in the list, and on SMS without one', () => {
    for (const sender of ['toden', 'organisation', 'simulated']) {
      runner.reset();
      mockPhone.current = { channels: ['sms', 'whatsapp'], whatsappSender: sender };
      const flow = render();
      expect([flow.via, flow.whatsappChoice, flow.offeredChannels]).toEqual(['whatsapp', true, ['whatsapp', 'sms']]);
    }
    runner.reset();
    mockPhone.current = { channels: ['sms', 'whatsapp'] };
    expect([render().via, render().whatsappChoice]).toEqual(['sms', true]);
  });

  it("follows the dial-code country's own channels, and starts again on its default when it changes", () => {
    mockPhone.current = { channels: ['sms', 'whatsapp'], whatsappSender: 'toden', countryChannels: { GB: ['sms'] } };
    expect(render().via).toBe('whatsapp');
    render().setPhoneCountry('GB');
    render(); // the new country's default lands from an effect, as React re-renders for it
    let flow = render();
    expect([flow.via, flow.whatsappChoice, flow.offeredChannels]).toEqual(['sms', false, ['sms']]);
    render().setPhoneCountry('NG');
    render();
    flow = render();
    expect([flow.via, flow.whatsappChoice, flow.offeredChannels]).toEqual(['whatsapp', true, ['whatsapp', 'sms']]);
  });

  it('keeps the channel the person picked while the country stays', () => {
    mockPhone.current = { channels: ['sms', 'whatsapp'], whatsappSender: 'toden' };
    render().setPhoneCountry('NG');
    render().setVia('sms');
    expect(render().via).toBe('sms');
  });

  it('a press of "Send code on WhatsApp" sends WhatsApp with the opt-in, fallbackShown false; before the engine, "Text me instead" is a send with none', async () => {
    mockPhone.current = { channels: ['sms', 'whatsapp'] };
    script('/contact/send', sentBy('whatsapp'), sentBy('sms', 'chal_2'));
    await render().send('whatsapp');
    expect(mockApi.bodies).toHaveLength(1);
    expect(lastBody()).toMatchObject({
      via: 'whatsapp',
      consent: { whatsappOptIn: { noticeId: 'whatsapp_otp_toden_v4', locale: 'en', shownAt: '2026-12-08T10:00:00.000Z', fallbackShown: false } },
    });
    expect(render().whatsappChoice).toBe(false);
    expect(render().otherChannel).toBe('sms');
    await render().send('sms');
    await flush();
    expect(lastBody().via).toBe('sms');
    expect(lastBody()).not.toHaveProperty('consent');
    expect(render().otherChannel).toBeNull();
  });

  it('a press of "Send code" with SMS chosen sends SMS with no opt-in', async () => {
    mockPhone.current = { channels: ['sms', 'whatsapp'] };
    script('/contact/send', legacySend());
    await render().send('sms');
    expect(mockApi.bodies).toHaveLength(1);
    expect(lastBody().via).toBe('sms');
    expect(lastBody()).not.toHaveProperty('consent');
    expect(render().otherChannel).toBeNull();
  });

  it("sends the organisation's own notice id when Core says the step sends from its own account", async () => {
    mockPhone.current = { channels: ['sms', 'whatsapp'], whatsappSender: 'organisation' };
    expect(render().whatsappChoice).toBe(true);
    script('/contact/send', sentBy('whatsapp'));
    await render().send('whatsapp');
    expect(lastBody()).toMatchObject({ via: 'whatsapp', consent: { whatsappOptIn: { noticeId: 'whatsapp_otp_v4', fallbackShown: false } } });
  });

  it('without SMS on offer, lists WhatsApp alone (no row), starts on it and reports fallbackShown false', async () => {
    mockPhone.current = { channels: ['whatsapp'] };
    expect([render().whatsappChoice, render().offeredChannels, render().via]).toEqual([true, ['whatsapp'], 'whatsapp']);
    script('/contact/send', sentBy('whatsapp'));
    await render().send('whatsapp');
    expect(lastBody()).toMatchObject({ consent: { whatsappOptIn: { fallbackShown: false } } });
  });

  it('offers WhatsApp even when Core served no organisation name, since the button names no one', async () => {
    mockPhone.current = { channels: ['sms', 'whatsapp'] };
    mockServedName.current = undefined;
    const flow = render();
    expect([flow.via, flow.whatsappChoice]).toEqual(['sms', true]);
    script('/contact/send', sentBy('whatsapp'));
    await flow.send('whatsapp');
    expect(lastBody()).toMatchObject({ via: 'whatsapp', consent: { whatsappOptIn: { noticeId: 'whatsapp_otp_toden_v4' } } });
  });

  it('after Core fell back to SMS, the "Send code on WhatsApp" link is a new press with a fresh opt-in', async () => {
    mockPhone.current = { channels: ['sms', 'whatsapp'] };
    script('/contact/send', sentBy('sms'), sentBy('whatsapp', 'chal_2'));
    await render().send('whatsapp');
    expect(render().otherChannel).toBe('whatsapp');
    jest.setSystemTime(START + 30_000);
    render().switchChannel('whatsapp');
    await flush();
    expect(mockApi.bodies).toHaveLength(2);
    expect(lastBody()).toMatchObject({
      via: 'whatsapp',
      consent: { whatsappOptIn: { noticeId: 'whatsapp_otp_toden_v4', shownAt: '2026-12-08T10:00:30.000Z', fallbackShown: false } },
    });
  });

  it('"Text me instead" on a WhatsApp code resends the same challenge by SMS, with no opt-in', async () => {
    mockPhone.current = { channels: ['sms', 'whatsapp'] };
    script('/contact/send', engineBy('whatsapp'));
    script('/contact/resend', engineBy('sms'));
    await render().send('whatsapp');
    expect(render().otherChannel).toBe('sms');
    render().switchChannel('sms');
    await flush();
    expect(mockApi.bodies).toHaveLength(1);
    expect(mockApi.resends).toEqual([{ challengeId: 'chal_1', sessionId: 'sess_1', switchTo: 'sms', clientRequestId: expect.any(String) }]);
    const flow = render();
    expect([flow.via, flow.engine.view.channel, flow.codeOut]).toEqual(['sms', 'sms', true]);
  });

  it("the engine's own fresh send carries no opt-in: after WhatsApp the choice shows again", async () => {
    mockPhone.current = { channels: ['sms', 'whatsapp'] };
    script('/contact/send', engineBy('whatsapp'));
    script('/contact/resend', { status: 410, body: { error: 'challenge_expired' } });
    await render().send('whatsapp');
    render().engine.resend();
    await flush();
    expect(mockApi.bodies).toHaveLength(1);
    const flow = render();
    expect(flow.codeOut).toBe(false);
    expect(flow.whatsappChoice).toBe(true);
    script('/contact/send', engineBy('sms', 'chal_2'));
    await flow.send('sms');
    expect(mockApi.bodies).toHaveLength(2);
    expect(lastBody().via).toBe('sms');
    expect(lastBody()).not.toHaveProperty('consent');
  });

  it("the engine's own fresh send after an SMS code goes by SMS, with no opt-in", async () => {
    mockPhone.current = { channels: ['sms', 'whatsapp'] };
    script('/contact/send', engineBy('sms'), engineBy('sms', 'chal_2'));
    script('/contact/resend', { status: 410, body: { error: 'challenge_expired' } });
    await render().send('sms');
    render().engine.resend();
    await flush();
    expect(mockApi.bodies).toHaveLength(2);
    expect(lastBody().via).toBe('sms');
    expect(lastBody()).not.toHaveProperty('consent');
  });

  it.each(['consent_notice_retired', 'consent_notice_unknown'])('on 400 %s, says so plainly and offers SMS when the step has it', async (error) => {
    mockPhone.current = { channels: ['sms', 'whatsapp'] };
    script('/contact/send', { status: 400, body: { error } });
    await render().send('whatsapp');
    await flush();
    const flow = render();
    expect(flow.entry.error).toBe("We couldn't send your code by WhatsApp. Please get it by text message instead.");
    expect([flow.whatsappChoice, flow.offeredChannels]).toEqual([true, ['whatsapp', 'sms']]);
    // The row and the button switch to SMS, as the words ask.
    expect(flow.via).toBe('sms');
  });

  it.each(['consent_notice_retired', 'consent_notice_unknown'])('on 400 %s on a WhatsApp-only step, offers no SMS', async (error) => {
    mockPhone.current = { channels: ['whatsapp'] };
    script('/contact/send', { status: 400, body: { error } });
    await render().send('whatsapp');
    await flush();
    const flow = render();
    expect(flow.entry.error).toBe("We couldn't send your code by WhatsApp right now. Please try again later or contact Acme Bank.");
    expect([flow.whatsappChoice, flow.offeredChannels]).toEqual([true, ['whatsapp']]);
    expect(flow.via).toBe('whatsapp');
  });

  it.each([
    ['Acme Bank', "We can't send a code right now. Please try again later or contact Acme Bank."],
    [undefined, "We can't send a code right now. Please try again later."],
  ])('on 402 insufficient_credits (organisation %s), asks for patience, never a retry', async (name, text) => {
    mockServedName.current = name;
    mockPhone.current = { channels: ['sms', 'whatsapp'] };
    script('/contact/send', { status: 402, body: { error: 'insufficient_credits' } });
    await render().send('whatsapp');
    await flush();
    expect(render().entry.error).toBe(text);
  });

  it('on 422 whatsapp_unavailable with SMS offered, points to text message, which Change offers', async () => {
    mockPhone.current = { channels: ['sms', 'whatsapp'] };
    script('/contact/send', { status: 422, body: { error: 'whatsapp_unavailable' } });
    await render().send('whatsapp');
    await flush();
    expect(render().entry.error).toBe("WhatsApp isn't available for this number. Please get your code by text message instead.");
    expect(render().offeredChannels).toContain('sms');
    expect(render().via).toBe('sms');
  });

  it('keeps WhatsApp chosen after a refusal that SMS does not answer', async () => {
    mockPhone.current = { channels: ['sms', 'whatsapp'], whatsappSender: 'toden' };
    script('/contact/send', { status: 402, body: { error: 'insufficient_credits' } });
    await render().send('whatsapp');
    await flush();
    expect(render().via).toBe('whatsapp');
  });

  it("once the poll shows Core texted the code itself, drops \"Text me instead\" and says so", async () => {
    mockPhone.current = { channels: ['sms', 'whatsapp'] };
    const sent = engineBy('whatsapp');
    script('/contact/send', { ...sent!, body: { ...sent!.body, delivery: { status: 'unknown', sendCount: 1 } } });
    script('/contact/challenges', { status: 200, body: { challengeId: 'chal_1', verified: false, deliveryChannel: 'whatsapp', delivery: { status: 'accepted', sendCount: 2 } } });
    await render().send('whatsapp');
    await flush();
    // No promise of a text under a WhatsApp code (owner, 2026-12-10).
    expect([render().otherChannel, render().engine.view.statusKey]).toEqual(['sms', 'contact.delivery.unknownWhatsapp']);
    await jest.advanceTimersByTimeAsync(3_000);
    await flush();
    expect([render().otherChannel, render().engine.view.statusKey]).toEqual([null, 'contact.delivery.smsFallbackSent']);
  });

  it('is not offered on the consent setting alone, without WhatsApp in the served channels', () => {
    mockPhone.current = { consent: { whatsappOptIn: true } };
    expect(render().whatsappChoice).toBe(false);
  });

  it('with two channels, the choice shows; without WhatsApp on offer, none, on SMS', () => {
    mockPhone.current = { channels: ['whatsapp', 'sms'] };
    expect(render().whatsappChoice).not.toBeNull();
    runner.reset();
    mockPhone.current = { channels: ['sms'] };
    const flow = render();
    expect([flow.via, flow.whatsappChoice]).toEqual(['sms', false]);
  });
});

describe("Core's 422 whatsapp_unavailable", () => {
  const unavailable: Reply = { status: 422, body: { error: 'whatsapp_unavailable', message: 'WhatsApp is unavailable.' } };
  const alertAfterSend = async () => {
    mockPhone.current = { channels: ['whatsapp'] };
    script('/contact/send', unavailable);
    await render().send('whatsapp');
    await flush();
    return render().entry.error;
  };

  it('says so plainly and names the organisation to contact', async () => {
    expect(await alertAfterSend()).toBe("We can't send codes by WhatsApp right now. Please try again later or contact Acme Bank.");
  });

  it("names the host's organisation when Core served none", async () => {
    mockServedName.current = undefined;
    mockHostName.current = 'Host Brand';
    expect(await alertAfterSend()).toContain('contact Host Brand.');
  });

  it('names no organisation it does not know', async () => {
    mockServedName.current = undefined;
    expect(await alertAfterSend()).toContain('contact the organisation that asked you to verify.');
  });
});

// QA H3: the consent Core records is the text "Send code on WhatsApp", so only
// a press of a control labelled exactly that carries `whatsappOptIn`.
describe('a new code for a WhatsApp step', () => {
  beforeEach(() => {
    mockPhone.current = { channels: ['sms', 'whatsapp'] };
  });

  it('4.5.0 Core: "Resend code" (or "Send a new code") shows the entry screen again and sends nothing', async () => {
    script('/contact/send', sentBy('whatsapp'));
    await render().send('whatsapp');
    expect(render().codeOut).toBe(true);
    await render().send();
    await flush();
    expect(mockApi.bodies).toHaveLength(1);
    expect([render().codeOut, render().whatsappChoice]).toEqual([false, true]);
  });

  it('engine mode: a new code shows the entry screen again; "Send code" with SMS chosen carries no consent', async () => {
    script('/contact/send', engineBy('whatsapp'), sentBy('sms', 'chal_2'));
    await render().send('whatsapp');
    await render().send();
    await flush();
    expect(mockApi.bodies).toHaveLength(1);
    expect(render().whatsappChoice).toBe(true);
    await render().send('sms');
    await flush();
    expect(lastBody()).toMatchObject({ via: 'sms' });
    expect(lastBody()).not.toHaveProperty('consent');
  });

  it('a resend of the WhatsApp code on screen sends no consent: Core keeps the first one', async () => {
    script('/contact/send', engineBy('whatsapp'));
    script('/contact/resend', engineBy('whatsapp'));
    await render().send('whatsapp');
    await flush();
    render().engine.resend();
    await flush();
    expect(mockApi.resends).toHaveLength(1);
    expect(mockApi.resends[0]).not.toHaveProperty('consent');
  });
});

// A send limit with a known wait (screens/useSendWait.ts): Send waits for the
// number it was refused for, the words count down, and both come back at zero.
describe('a send limit with a known wait', () => {
  const limited = { status: 429, body: { error: 'send_rate_limited', reason: 'destination_limit', retryAfterSeconds: 3 } };
  const words = (n: number) => `A code was just sent to this number. You can ask for a new one in ${n} second${n === 1 ? '' : 's'}.`;

  it('holds Send and counts down, then lets the person send again', async () => {
    script('/contact/send', limited, legacySend());
    await render().send();
    await flush();
    expect([render().sendWait.held, render().canSend, render().sendWait.liveText]).toEqual([true, false, words(3)]);
    // Heard once, as first shown: the alert keeps the words it was written with.
    expect(render().entry.error).toBe(words(3));
    await render().send();
    await flush();
    expect(mockApi.bodies).toHaveLength(1);
    jest.advanceTimersByTime(2_000);
    expect(render().sendWait.liveText).toBe(words(1));
    jest.advanceTimersByTime(1_000);
    render();
    expect([render().sendWait.held, render().canSend, render().entry.error]).toEqual([false, true, null]);
    await render().send();
    await flush();
    expect(mockApi.bodies).toHaveLength(2);
  });

  it('does not hold a different number', async () => {
    script('/contact/send', limited);
    await render().send();
    await flush();
    expect(render().sendWait.held).toBe(true);
    render().setPhone({ e164: '+2348099999999', isValid: true });
    expect([render().sendWait.held, render().canSend]).toEqual([false, true]);
  });
});

// E2E K-WEB-SMS-SWITCH: Core's automatic SMS fallback of a WhatsApp code it
// answered `accepted`. The step keeps asking (with backoff, a minute in all)
// until a status read names SMS, then says so and drops "Text me instead".
describe("Core's SMS fallback of an accepted WhatsApp code", () => {
  const accepted = (channel: string, sendCount: number): Reply => ({
    status: 200,
    body: { challengeId: 'chal_1', verified: false, deliveryChannel: channel, delivery: { status: 'accepted', sendCount, resendAvailableAt: '2026-12-08T10:00:30.000Z' } },
  });
  const left = () => mockApi.replies.get('/contact/challenges')?.length ?? 0;

  it('is seen about 20 s after the send: the SMS line shows and "Text me instead" goes', async () => {
    mockPhone.current = { channels: ['sms', 'whatsapp'] };
    // Core answers the WhatsApp send `accepted`: handed to WhatsApp, not delivered.
    script('/contact/send', engineBy('whatsapp'));
    script('/contact/challenges', ...Array.from({ length: 5 }, () => accepted('whatsapp', 1)), accepted('sms', 2));
    await render().send('whatsapp');
    await flush();
    // Polls at 3, 6, 9, 12, 18 s read WhatsApp; the one at 24 s reads SMS.
    for (let i = 0; i < 20; i += 1) { await jest.advanceTimersByTimeAsync(1_000); await flush(); }
    expect([render().otherChannel, render().engine.view.statusKey]).toEqual(['sms', null]);
    for (let i = 0; i < 5; i += 1) { await jest.advanceTimersByTimeAsync(1_000); await flush(); }
    expect([render().otherChannel, render().engine.view.statusKey]).toEqual([null, 'contact.delivery.smsFallbackSent']);
  });

  it('asks for at most about a minute, then stops quietly', async () => {
    mockPhone.current = { channels: ['sms', 'whatsapp'] };
    // Core answers the WhatsApp send `accepted`: handed to WhatsApp, not delivered.
    script('/contact/send', engineBy('whatsapp'));
    script('/contact/challenges', ...Array.from({ length: 20 }, () => accepted('whatsapp', 1)));
    await render().send('whatsapp');
    await flush();
    for (let i = 0; i < 12; i += 1) { await jest.advanceTimersByTimeAsync(1_000); await flush(); }
    expect(20 - left()).toBe(4);
    for (let i = 0; i < 120; i += 1) { await jest.advanceTimersByTimeAsync(1_000); await flush(); }
    expect(20 - left()).toBe(10);
    expect(render().engine.view.statusKey).toBeNull();
  });
});

// The code screen's Change and the confirmed beat (user requests 2026-12-13).
describe('the code screen', () => {
  it('Change brings the entry screen back with the number still in it, and a new send clears it', async () => {
    script('/contact/send', legacySend(), legacySend('chal_2'));
    await render().send();
    expect(render().codeOut).toBe(true);
    render().changeDestination();
    let flow = render();
    expect([flow.codeOut, flow.phone.e164]).toEqual([false, '+2348012345678']);
    await flow.send();
    flow = render();
    expect(flow.codeOut).toBe(true);
    expect(mockApi.bodies).toHaveLength(2);
  });

  it('a correct code shows the confirmed state, and the flow moves on after the beat, not at once', async () => {
    script('/contact/send', legacySend());
    script('/contact/check', { status: 200, body: { token: 'proof_1' } });
    await render().send();
    await render().check('123456');
    await flush();
    expect([render().justVerified, mockAdvanced.count]).toEqual([true, 0]);
    jest.advanceTimersByTime(699);
    expect(mockAdvanced.count).toBe(0);
    jest.advanceTimersByTime(1);
    expect(mockAdvanced.count).toBe(1);
  });

  it('counts each wrong code, for the boxes to shake', async () => {
    script('/contact/send', legacySend());
    script('/contact/check', { status: 400, body: { error: 'invalid_code', attemptsRemaining: 2 } });
    await render().send();
    expect(render().wrongCodes).toBe(0);
    await render().check('123456');
    await flush();
    expect(render().wrongCodes).toBe(1);
  });
});
