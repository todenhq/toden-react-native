import type { HookRunner } from './helpers/hookRunner';
import type { ContactCodeFlow } from '../screens/useContactCodeFlow';
import { createFlowApi, newFlowApiState } from './helpers/hookFlowApi';
import { engineSend, legacySend, type Reply } from './helpers/engineHarness';

// ─── The hook's wiring around the step gate (QA4-01, round 5 decision 1) ─────
//
// On React Native `busy` is React state and lags a tap, so the gate's feed
// from the engine, and the hand-offs the hook gives the engine (clear the
// code, write the alert, end the session, send again), are what stop a second
// paid /contact/send. (The driver refuses a send while busy too, so the
// gate's own effect shows in what a refused tap leaves alone: the channel
// and the busy state.) Each case below fails when one of those wires is cut:
// the engine-busy feed, the binding's `isBusy` and `busy`, the used-up and
// sendNew primary going round the gate, `clearCode` and `writeError` in
// either hook, and `endsSession` in useContactEngine.

const mockApi = newFlowApiState();
const mockDeclined: unknown[][] = [];
const mockStore = {
  getState: () => ({
    api: createFlowApi(mockApi),
    setContactDestination: () => undefined,
    setContactChallenge: () => undefined,
    setContactVerified: () => undefined,
    markDeclined: (...args: unknown[]) => void mockDeclined.push(args),
    contact: {},
  }),
};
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
const sends = () => mockApi.calls.filter((p) => p === '/contact/send').length;
const START = Date.parse('2026-11-17T10:00:00.000Z');
const OPEN = '2026-11-17T09:59:00.000Z';

beforeEach(() => {
  jest.useFakeTimers({ now: START });
  runner.reset();
  mockDeclined.length = 0;
  Object.assign(mockApi, newFlowApiState());
});
afterEach(() => {
  runner.unmount();
  jest.useRealTimers();
});

describe('a resend is in flight', () => {
  it('the engine reads busy, and a send tap and the other-channel tap do nothing', async () => {
    script('/contact/send', engineSend('accepted', OPEN));
    script('/contact/resend', engineSend('pending', '2026-11-17T10:00:30.000Z'));
    await render().send();
    const release = hold('/contact/resend');
    render().engine.resend();
    expect(render().engine.busy).toBe(true);
    await render().send();
    await render().send('whatsapp');
    expect(sends()).toBe(1);
    // A refused tap changes nothing: the channel stays, the step is not busy.
    expect([render().via, render().busy]).toEqual(['sms', false]);
    release();
    await flush();
  });
});

describe('the "Send a new code" primary', () => {
  it('two taps before the re-render post exactly one /contact/send', async () => {
    script('/contact/send', engineSend('accepted', OPEN), legacySend('chal_2'));
    script('/contact/resend', { status: 404, body: { error: 'challenge_not_found' } });
    await render().send();
    render().engine.resend();
    await flush();
    expect(render().engine.view.primary).toBe('sendNew');
    const release = hold('/contact/send');
    const flow = render();
    flow.primary();
    flow.primary();
    // Through the gate: the step shows busy while the send is out.
    expect(render().busy).toBe(true);
    await flush();
    expect(sends()).toBe(2);
    release();
    await flush();
  });
});

describe('what a resend answer hands back to the step', () => {
  it('a 200 empties the typed code', async () => {
    script('/contact/send', engineSend('accepted', OPEN));
    script('/contact/resend', engineSend('pending', '2026-11-17T10:00:30.000Z'));
    await render().send();
    render().setCode('123');
    expect(render().entry.code).toBe('123');
    render().engine.resend();
    await flush();
    expect(render().entry.code).toBe('');
  });

  it('a 503 writes the alert under the field', async () => {
    script('/contact/send', engineSend('accepted', OPEN));
    script('/contact/resend', { status: 503, body: { error: 'engine_unavailable' } });
    await render().send();
    render().engine.resend();
    await flush();
    expect(render().entry.error).toEqual(expect.any(String));
    expect(render().entry.error).not.toBe('');
  });

  it('a 409 session_declined marks the session declined', async () => {
    script('/contact/send', engineSend('accepted', OPEN));
    script('/contact/resend', { status: 409, body: { error: 'session_declined', reasonCode: 'contact_attempts_exceeded' } });
    await render().send();
    render().engine.resend();
    await flush();
    expect(mockDeclined).toHaveLength(1);
    expect(mockDeclined[0]![1]).toBe('phone');
  });
});

describe('the legacy used-up flag in engine mode (QA4-07, round 5 decision 9)', () => {
  const usedUp = { status: 400, body: { error: 'invalid_code', attemptsRemaining: 0 } };

  it('stays clear after a used-up answer for the current code; the engine owns the lock', async () => {
    script('/contact/send', engineSend('accepted', OPEN));
    script('/contact/check', usedUp);
    await render().send();
    await render().check('123456');
    const flow = render();
    expect([flow.entry.usedUp, flow.locked, flow.engine.view.primary]).toEqual([false, true, 'resendNew']);
  });

  it('stays clear when the resend is unavailable and the fallback send is refused', async () => {
    script('/contact/send', engineSend('accepted', OPEN), { status: 429, body: { error: 'send_rate_limited' } });
    script('/contact/check', usedUp);
    script('/contact/resend', { status: 404, body: { error: 'feature_unavailable' } });
    await render().send();
    await render().check('123456');
    render().primary();
    await flush();
    expect(mockApi.calls).toEqual(['/contact/send', '/contact/check', '/contact/resend', '/contact/send']);
    const flow = render();
    expect([flow.engineMode, flow.entry.usedUp, flow.locked]).toEqual([false, false, false]);
  });
});
