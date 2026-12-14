import type { HookRunner } from './helpers/hookRunner';
import type { EngineDriverApi } from '../lib/contact-engine-driver';
import type { ContactEngineBinding } from '../lib/contact-engine-binding';
import { defaultText } from '../i18n/translate';
import type { ResendControlShape } from '../lib/contact-resend-focus';
import { engineHeadingOn, stepHeadingRef } from '../lib/step-heading';

// ─── The engine hooks themselves (review M5R3-TEST-01, round 4) ──────────────
//
// No renderer is installed, so `react` is swapped for a minimal hook runner
// (helpers/hookRunner.ts) and `react-native` for recorders, and each hook
// runs commit by commit as a screen would. This pins the hook layer the
// plain-function tests cannot see: useContactEngine speaks what the
// announcement rule returns (U1 to U2 says "You can send a new code now.";
// R10's note on iOS), queued (A11Y-06); useResendFocusHandoff hands focus on
// only after the person's tap, and only with a screen reader on (A11Y-04).

const mockSaid: Array<[string, unknown]> = [];
const mockFocus: unknown[] = [];
const mockEnv = { os: 'ios', screenReader: true };
jest.mock(
  'react-native',
  () => ({
    Platform: { get OS() { return mockEnv.os; } },
    AccessibilityInfo: {
      announceForAccessibility: (t: string) => mockSaid.push([t, 'plain']),
      announceForAccessibilityWithOptions: (t: string, o: unknown) => mockSaid.push([t, o]),
      isScreenReaderEnabled: () => Promise.resolve(mockEnv.screenReader),
      sendAccessibilityEvent: (node: unknown) => mockFocus.push(node),
    },
  })
);
jest.mock('react', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHookRunner } = jest.requireActual('./helpers/hookRunner') as typeof import('./helpers/hookRunner');
  const runner = createHookRunner();
  return { ...(jest.requireActual('react') as object), __runner: runner, useRef: runner.useRef, useState: runner.useState, useReducer: runner.useReducer, useEffect: runner.useEffect };
});

/* eslint-disable @typescript-eslint/no-require-imports */
const runner = (require('react') as { __runner: HookRunner }).__runner;
const { useContactEngine } = require('../screens/useContactEngine') as typeof import('../screens/useContactEngine');
const { useResendFocusHandoff } = require('../screens/useResendFocusHandoff') as typeof import('../screens/useResendFocusHandoff');
/* eslint-enable @typescript-eslint/no-require-imports */

const START = Date.parse('2026-11-17T10:00:00.000Z');
const flush = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};
const accepted = (resendAvailableAt: string) => ({
  status: 200,
  body: { challengeId: 'chal_1', expiresAt: '2026-11-17T10:10:00.000Z', deliveryChannel: 'sms', codeLength: 6, delivery: { status: 'accepted', sendCount: 1, resendAvailableAt } },
  clock: { date: null, retryAfter: null, receivedAtMs: Date.now() },
});

beforeEach(() => {
  jest.useFakeTimers({ now: START });
  runner.reset();
  mockSaid.length = 0;
  mockFocus.length = 0;
  Object.assign(mockEnv, { os: 'ios', screenReader: true });
});
afterEach(() => {
  runner.unmount();
  jest.useRealTimers();
});

describe('useContactEngine speaks what the rule returns', () => {
  const mount = (api: Partial<EngineDriverApi>) => {
    const options = {
      api: api as EngineDriverApi,
      channel: 'phone' as const,
      sessionId: 'sess_1',
      stepBusy: () => false,
      endsSession: () => false,
      sendAgain: () => undefined,
      clearCode: () => undefined,
      writeError: () => undefined,
      copy: { t: defaultText },
    };
    return (): ContactEngineBinding => runner.render(() => useContactEngine(options));
  };

  it('U1 to U2: "You can send a new code now.", once, queued', async () => {
    const render = mount({ contactSendTimed: async () => accepted('2026-11-17T10:00:30.000Z') });
    await render().send({ channel: 'phone', destination: '+2348012345678', codeLength: 6, via: 'sms' });
    render().codeUsedUp(1);
    expect(render().view).toMatchObject({ resend: 'countdown', primary: 'resendNew' });
    jest.setSystemTime(START + 30_000);
    expect(render().view).toMatchObject({ resend: 'ready', primary: 'resendNew' });
    render();
    expect(mockSaid).toEqual([['You can send a new code now.', { queue: true }]]);
  });

  it('R10 on iOS: the limit note is said once when it appears', async () => {
    const render = mount({
      contactSendTimed: async () => accepted('2026-11-17T09:59:00.000Z'),
      contactResend: async () => ({ kind: 'http', status: 429, body: { error: 'resend_limit_reached' }, clock: { date: null, retryAfter: null, receivedAtMs: Date.now() }, error: new Error('refused') }),
    });
    await render().send({ channel: 'phone', destination: '+2348012345678', codeLength: 6, via: 'sms' });
    render().resend();
    await flush();
    expect(render().view.resendNoteKey).toBe('contact.delivery.resendLimit');
    render();
    expect(mockSaid).toEqual([['No more codes can be sent. Enter the last code you received.', { queue: true }]]);
  });
});

describe('useResendFocusHandoff', () => {
  const primary = { current: { node: 'primary' } };
  let engineMode = true;
  const commit = (shape: ResendControlShape, busy: boolean, codeField: 'enabled' | 'disabled' = 'enabled', primaryUsable = true) =>
    runner.render(() => useResendFocusHandoff({ engineMode, shape, busy, codeField, primaryUsable, primary: primary as never }));

  it('after a tap, a limit answer moves focus to the field (it remounts)', async () => {
    commit('button', false).tapped();
    commit('button', true);
    commit('note', false);
    await flush();
    expect(commit('note', false).fieldFocus).toBe(1);
  });

  it('after a tap, a 410 moves focus to the primary', async () => {
    commit('button', false).tapped();
    commit('none', false, 'disabled');
    await flush();
    expect(mockFocus).toEqual([primary.current]);
  });

  it('after a tap, a 410 with the primary disabled moves focus to the step heading (F6)', async () => {
    const heading = { node: 'heading' };
    const release = stepHeadingRef(heading as never);
    commit('button', false).tapped();
    commit('none', false, 'disabled', false);
    await flush();
    release();
    expect(mockFocus).toEqual([heading]);
  });

  it('without a heading on screen (engine off) the hand-off uses the primary, as before', async () => {
    commit('button', false).tapped();
    commit('none', false, 'disabled', false);
    await flush();
    expect(mockFocus).toEqual([primary.current]);
  });

  it('turns the title into the heading in engine mode only, and off when the step leaves', () => {
    commit('button', false);
    expect(engineHeadingOn()).toBe(true);
    runner.unmount();
    expect(engineHeadingOn()).toBe(false);
    engineMode = false;
    commit('none', false);
    expect(engineHeadingOn()).toBe(false);
    engineMode = true;
  });

  it('a countdown ending (no tap) moves nothing', async () => {
    commit('button', false);
    commit('none', false, 'disabled');
    await flush();
    expect([mockFocus, commit('none', false).fieldFocus]).toEqual([[], 0]);
  });

  it('nothing moves without a screen reader', async () => {
    mockEnv.screenReader = false;
    commit('button', false).tapped();
    commit('none', false, 'disabled');
    await flush();
    expect(mockFocus).toEqual([]);
  });
});
