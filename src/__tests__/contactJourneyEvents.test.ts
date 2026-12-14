import { VerificationApiError } from '../services/api';
import type { HookRunner } from './helpers/hookRunner';
import type { ContactCodeFlow } from '../screens/useContactCodeFlow';
import { engineSend, legacySend, type Reply } from './helpers/engineHarness';

// ─── The contact step's drop-off events (4.5.0), through the engine's hooks ──
//
// A code asked for again is `code_resent`, a wrong or used-up code is
// `code_invalid`. The phone code engine moved the step's calls into
// useContactCodeFlow and useContactEngine, so these pin both modes still
// record them, the engine's accepted resend included. Same hook runner and
// scripted api as contactCodeFlowHook.test.ts.

const mockEvents: string[] = [];
jest.mock('../lib/step-log', () => ({
  ...(jest.requireActual('../lib/step-log') as object),
  recordJourneyEvent: (code: string, detail?: string) => mockEvents.push(`${code}:${detail}`),
}));

const mockApi = { calls: [] as string[], replies: new Map<string, Reply[]>(), held: new Map<string, Promise<void>>() };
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
    async contactSendTimed() {
      const r = (await next('/contact/send'))!;
      if (r.status >= 300) throw refusal(r);
      return { status: r.status, body: r.body, clock: clock() };
    },
    async contactResend() {
      const r = (await next('/contact/resend'))!;
      return { kind: 'http', status: r.status, body: r.body, clock: clock(), error: r.status < 300 ? null : refusal(r) };
    },
    async contactChallengeStatus() {
      return { kind: 'transport', clock: clock(), error: new TypeError('offline') };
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
  useVerificationConfig: () => ({ phoneVerification: { codeLength: 6 }, language: 'en' }),
  useEffectiveCountry: () => 'NG',
  useVerificationStore: () => mockStore,
  useFlowState: (pick: (s: unknown) => unknown) => pick({ contact: { phoneNumber: '+2348012345678' }, sessionId: 'sess_1' }),
}));
jest.mock('../i18n/useText', () => ({
  useText: () => (jest.requireActual('../i18n/translate') as typeof import('../i18n/translate')).defaultText,
}));
jest.mock('../screens/useContactAdvance', () => ({ useContactAdvance: () => ({ recovery: false, advance: () => undefined }) }));

/* eslint-disable @typescript-eslint/no-require-imports */
const runner = (require('react') as { __runner: HookRunner }).__runner;
const { useContactCodeFlow } = require('../screens/useContactCodeFlow') as typeof import('../screens/useContactCodeFlow');
/* eslint-enable @typescript-eslint/no-require-imports */

const render = (): ContactCodeFlow => runner.render(() => useContactCodeFlow('phone'));
const flush = async () => {
  for (let i = 0; i < 30; i += 1) await Promise.resolve();
};
const script = (path: string, ...replies: Reply[]) => mockApi.replies.set(path, [...(mockApi.replies.get(path) ?? []), ...replies]);
const hold = (path: string) => {
  let release: () => void = () => undefined;
  mockApi.held.set(path, new Promise<void>((done) => (release = done)));
  return () => (mockApi.held.delete(path), release());
};
const wrong = (attemptsRemaining: number) => ({ status: 400, body: { error: 'invalid_code', attemptsRemaining } });

beforeEach(() => {
  jest.useFakeTimers({ now: Date.parse('2026-11-17T10:00:00.000Z') });
  runner.reset();
  mockEvents.length = 0;
  Object.assign(mockApi, { calls: [], replies: new Map(), held: new Map() });
});
afterEach(() => {
  runner.unmount();
  jest.useRealTimers();
});

describe('the contact step records what got in the way', () => {
  it('flag-off Core: a send after a code is code_resent, a wrong code code_invalid', async () => {
    script('/contact/send', legacySend(), legacySend('chal_2'));
    script('/contact/check', wrong(2));
    await render().send();
    expect(mockEvents).toEqual([]);
    await render().send();
    await render().check('123456');
    expect(mockEvents).toEqual(['code_resent:phone', 'code_invalid:phone']);
  });

  it('engine mode: an accepted resend is code_resent, a refused one is not', async () => {
    script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    script('/contact/resend', { status: 429, body: { error: 'resend_too_soon' } }, engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    await render().send();
    render().engine.resend();
    await flush();
    expect(mockEvents).toEqual([]);
    jest.advanceTimersByTime(60_000);
    render().engine.resend();
    await flush();
    expect(mockApi.calls.filter((p) => p === '/contact/resend')).toHaveLength(2);
    expect(mockEvents).toEqual(['code_resent:phone']);
  });

  it('a used-up code is code_invalid', async () => {
    script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    script('/contact/check', wrong(0));
    await render().send();
    await render().check('123456');
    expect(mockEvents).toEqual(['code_invalid:phone']);
  });

  it('a right code records nothing', async () => {
    script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    script('/contact/check', { status: 200, body: {} });
    await render().send();
    await render().check('123456');
    expect(mockApi.calls).toEqual(['/contact/send', '/contact/check']);
    expect(mockEvents).toEqual([]);
  });
});
