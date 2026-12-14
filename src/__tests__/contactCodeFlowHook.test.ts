import { VerificationApiError } from '../services/api';
import type { HookRunner } from './helpers/hookRunner';
import type { ContactCodeFlow } from '../screens/useContactCodeFlow';
import { engineSend, legacySend, type Reply } from './helpers/engineHarness';

// ─── useContactCodeFlow itself, commit by commit (QA3-02, round 4) ───────────
//
// The hook runs under the minimal hook runner (helpers/hookRunner.ts) with
// the store, config and advance hooks faked and a scripted api, so what QA3-02
// found unpinned one layer up is driven here through the real hook: the
// engine's own send reaching the gate's `run` after a check (R22), engine
// mode and `codeUsedUp` reaching the lock (R4b, R4c), the legacy used-up flag
// reaching the lock, the check and the primary (R7b, R7c, R16), and a stale
// used-up answer (round 4 decision 1).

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
const usedUp = { status: 400, body: { error: 'invalid_code', attemptsRemaining: 0 } };
const START = Date.parse('2026-11-17T10:00:00.000Z');

beforeEach(() => {
  jest.useFakeTimers({ now: START });
  runner.reset();
  Object.assign(mockApi, { calls: [], replies: new Map(), held: new Map() });
});
afterEach(() => {
  runner.unmount();
  jest.useRealTimers();
});

describe('legacy (4.5.0)', () => {
  it('a used-up answer locks; a second check posts nothing; the primary sends a new code (R7b, R7c, R16)', async () => {
    script('/contact/send', legacySend(), legacySend('chal_2'));
    script('/contact/check', usedUp);
    await render().send();
    await render().check('123456');
    expect(render().locked).toBe(true);
    await render().check('123456');
    expect(mockApi.calls).toEqual(['/contact/send', '/contact/check']);
    render().primary();
    await flush();
    expect(mockApi.calls).toEqual(['/contact/send', '/contact/check', '/contact/send']);
  });
});

describe('engine mode', () => {
  it('a used-up answer for the code on screen locks through the engine (R4b, R4c)', async () => {
    script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    script('/contact/check', usedUp);
    await render().send();
    expect(render().engineMode).toBe(true);
    await render().check('123456');
    const flow = render();
    expect([flow.locked, flow.engine.view.primary]).toEqual([true, 'resendNew']);
  });

  it('a 404 during a check: one /contact/send, after the check answers (R22)', async () => {
    script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'), legacySend('chal_2'));
    script('/contact/resend', { status: 404, body: { error: 'feature_unavailable' } });
    script('/contact/check', { status: 400, body: { error: 'invalid_code', attemptsRemaining: 2 } });
    await render().send();
    const releaseResend = hold('/contact/resend');
    const releaseCheck = hold('/contact/check');
    render().engine.resend();
    const checked = render().check('123456');
    releaseResend();
    await flush();
    expect(mockApi.calls.filter((p) => p === '/contact/send')).toHaveLength(1);
    releaseCheck();
    await checked;
    await flush();
    expect(mockApi.calls).toEqual(['/contact/send', '/contact/resend', '/contact/check', '/contact/send']);
    expect(render().challengeId).toBe('chal_2');
  });

  it('a used-up answer about a code a resend replaced keeps the field open (decision 1)', async () => {
    script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    script('/contact/resend', engineSend('pending', '2026-11-17T10:00:30.000Z'));
    script('/contact/check', usedUp);
    await render().send();
    // The resend is out, the old code is typed, the resent code lands, then the check answers.
    const releaseResend = hold('/contact/resend');
    const releaseCheck = hold('/contact/check');
    render().engine.resend();
    const checked = render().check('123456');
    releaseResend();
    await flush();
    expect(render().engine.codeEpoch).toBe(2);
    releaseCheck();
    await checked;
    const flow = render();
    expect([flow.locked, flow.entry.usedUp, flow.engine.view.codeField]).toEqual([false, false, 'enabled']);
    expect(flow.entry.error).toBe('This code is no longer valid. Request a new one.');
  });
});
