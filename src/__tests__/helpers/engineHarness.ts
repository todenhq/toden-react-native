import { VerificationApiError } from '../../services/api';
import type { EngineAnswer, JsonBody } from '../../lib/contact-engine-answer';
import { createContactEngineDriver, type EngineDriver } from '../../lib/contact-engine-driver';
import type { EngineState } from '../../lib/contact-engine-model';
import { engineErrorText } from '../../lib/contact-engine-copy';
import { defaultText } from '../../i18n/translate';
import type { ContactResendBody, ContactSendBody } from '../../services/contactEngineApi';
import { createFakeClock, flushMicrotasks, type FakeClock } from './fakeTimers';

// ─── The engine driver against a scripted Core ────────────────────────────────
//
// Each call takes the next scripted reply for its path (`null` = nothing came
// back) and is recorded, so a test asserts the exact request list the step
// makes. The step's callbacks are recorded too: the alert, code clears and
// the sends the engine asks for (fallback, fresh), which run the same send.

export type Reply = { status: number; body: JsonBody | null; headers?: Record<string, string> } | null;

export interface Harness {
  driver: EngineDriver;
  clock: FakeClock;
  calls: Array<{ path: string; body?: unknown }>;
  alerts: Array<string | null>;
  clears: number;
  /** How many times the driver published a change to the step. */
  changes: number;
  script(path: string, ...replies: Reply[]): void;
  /** Holds every later call on `path` until the returned release runs. */
  hold(path: string): () => void;
  /** The step's send: today's body, through the driver. */
  send(): Promise<void>;
  /** Lets every pending promise (and the fallback send it may start) settle. */
  settle(): Promise<void>;
}

export const SEND_BODY: ContactSendBody = {
  channel: 'phone',
  destination: '+2348012345678',
  codeLength: 6,
  sessionId: 'sess_1',
  country: 'NG',
  via: 'sms',
};

/** Today's body for a step with no session. */
export const SESSIONLESS_SEND_BODY: ContactSendBody = {
  channel: 'phone',
  destination: '+2348012345678',
  codeLength: 6,
  country: 'NG',
  via: 'whatsapp',
};

export function createHarness(
  options: {
    mint?: () => string; stepBusy?: () => boolean; endsSession?: (err: unknown) => boolean;
    /** The flow's session; `null` for a sessionless step (default `sess_1`). */
    sessionId?: string | null;
  } = {},
): Harness {
  const clock = createFakeClock(Date.parse('2026-11-17T10:00:00.000Z'));
  const queues = new Map<string, Reply[]>();
  const calls: Harness['calls'] = [];
  const alerts: Harness['alerts'] = [];
  const pending: Array<Promise<unknown>> = [];
  const gates = new Map<string, Promise<void>>();

  const next = (path: string): Reply => {
    const queue = queues.get(path) ?? [];
    if (!queue.length) throw new Error(`no reply scripted for ${path}`);
    return queue.shift()!;
  };
  const clockOf = (reply: NonNullable<Reply>) => ({
    date: reply.headers?.date ?? null,
    retryAfter: reply.headers?.['retry-after'] ?? null,
    receivedAtMs: clock.now(),
  });
  const errorOf = (reply: NonNullable<Reply>) =>
    new VerificationApiError('refused', reply.status, typeof reply.body?.error === 'string' ? reply.body.error : undefined, reply.body ?? {});
  const answer = async (path: string): Promise<EngineAnswer> => {
    await gates.get(path);
    const reply = next(path);
    if (reply === null) throw new TypeError('Network request failed');
    const ok = reply.status < 300;
    return { kind: 'http', status: reply.status, body: reply.body, clock: clockOf(reply), error: ok ? null : errorOf(reply) };
  };

  const api = {
    async contactSendTimed(body: ContactSendBody) {
      calls.push({ path: '/contact/send', body });
      const reply = next('/contact/send');
      if (reply === null) throw new TypeError('Network request failed');
      if (reply.status >= 300) throw errorOf(reply);
      return { status: reply.status, body: reply.body, clock: clockOf(reply) };
    },
    async contactResend(body: ContactResendBody) {
      calls.push({ path: '/contact/resend', body });
      return answer('/contact/resend');
    },
    async contactChallengeStatus(challengeId: string, sessionId?: string, challengeToken?: string) {
      calls.push({ path: '/contact/challenges', body: { challengeId, sessionId, ...(challengeToken ? { challengeToken } : {}) } });
      return answer('/contact/challenges');
    },
  };

  const harness: Harness = {
    clock,
    calls,
    alerts,
    clears: 0,
    changes: 0,
    script(path, ...replies) {
      queues.set(path, [...(queues.get(path) ?? []), ...replies]);
    },
    hold(path) {
      let release: () => void = () => undefined;
      gates.set(path, new Promise<void>((resolve) => (release = resolve)));
      return () => release();
    },
    async send() {
      await harness.driver.send(options.sessionId === null ? SESSIONLESS_SEND_BODY : SEND_BODY);
    },
    async settle() {
      for (let i = 0; i < 3; i += 1) {
        await Promise.all(pending.splice(0));
        await flushMicrotasks();
      }
    },
    driver: createContactEngineDriver({
      api,
      context: { previewMode: false, contactChannel: 'phone' },
      sessionId: () => (options.sessionId === undefined ? 'sess_1' : options.sessionId ?? undefined),
      stepBusy: options.stepBusy ?? (() => false),
      endsSession: options.endsSession ?? (() => false),
      send: () => {
        pending.push(harness.send());
      },
      clearCode: () => {
        harness.clears += 1;
      },
      writeError: (state: EngineState) => {
        alerts.push(engineErrorText(state.error, { t: defaultText }));
      },
      onChange: () => {
        harness.changes += 1;
      },
      timers: clock.timers,
      now: clock.now,
      mintRequestId: options.mint,
    }),
  };
  return harness;
}

export const engineSend = (status: string, resendAvailableAt: string | null | undefined, challengeId = 'chal_1'): Reply => ({
  status: 200,
  body: {
    challengeId,
    expiresAt: '2026-11-17T10:10:00.000Z',
    deliveryChannel: 'sms',
    codeLength: 6,
    delivery: { status, sendCount: 1, ...(resendAvailableAt === undefined ? {} : { resendAvailableAt }) },
  },
});

export const legacySend = (challengeId = 'chal_1'): Reply => ({
  status: 200,
  body: { challengeId, expiresAt: '2026-11-17T10:10:00.000Z', deliveryChannel: 'sms', codeLength: 6 },
});
