// ─── The phone code engine's calls ───────────────────────────────────────────
//
// Spread into the api object by services/api.ts (one line), so they share its
// base URL, headers and `respond`, which means `onRefusal` sees every refusal
// here too (the declined-session store path included). Each call reads the
// `Date` and `Retry-After` headers and the local receipt time BEFORE the body
// goes through `respond`, because the countdown is computed from them.
//
// `contactSendTimed` is `contactSend` with a clock: the same path, body and
// headers, nothing else (a test pins the `fetch` arguments). It returns the body and
// throws what `contactSend` throws; the clock of a refusal is kept in a
// side table read by `answerFromSendError`. Not a subclass of
// VerificationApiError: this module and api.ts import each other, and a
// class declared at load time cannot extend a class that is not loaded yet.
// Resend and status never throw for an HTTP refusal: they answer
// `{ status, body, clock, error }`, and throw only when nothing came back.
//
// Resend and status abort after ENGINE_FETCH_TIMEOUT_MS (review M5-SEC-05):
// React Native's fetch has no default timeout, and a resend that never settles
// would keep the step busy for good. The abort is rethrown as the TypeError a
// dropped connection throws, so it takes the "no answer from Core" path (one
// retry with the same id). The send has no deadline (round 3 decision 1,
// M5-QA2-01): it is 4.5.0's call, and cutting off a slow paid send invited a
// second one.

import { VerificationApiError } from './api';
import { isObject, type EngineAnswer, type EngineClock, type JsonBody } from '../lib/contact-engine-answer';
import { isNetworkFailure, networkErrorDetail, recordJourneyEvent } from '../lib/step-log';

/** Exactly what `contactSend` posts. */
export interface ContactSendBody {
  channel: 'email' | 'phone';
  destination: string;
  country?: string;
  via?: 'sms' | 'whatsapp';
  codeLength?: number;
  maxAttempts?: number;
  sessionId?: string;
  /** The WhatsApp opt-in the person gave (config/whatsapp-optin.ts). Phone only. */
  consent?: WhatsappConsent;
}

export type WhatsappConsent = {
  whatsappOptIn: { noticeId: string; locale: string; shownAt: string; fallbackShown: boolean };
};

/**
 * The send body the contact step has always posted, key for key: the
 * session names the attempt, the phone step adds its country and channel.
 */
export function contactSendBody(args: {
  channel: 'email' | 'phone';
  destination: string;
  codeLength: number;
  sessionId?: string | null;
  maxAttempts?: number | null;
  country?: string | null;
  via: 'sms' | 'whatsapp';
  consent?: WhatsappConsent;
}): ContactSendBody {
  const { channel, destination, codeLength, sessionId, maxAttempts, country, via, consent } = args;
  const isEmail = channel === 'email';
  return {
    channel,
    destination,
    codeLength,
    ...(sessionId ? { sessionId } : {}),
    ...(maxAttempts != null ? { maxAttempts } : {}),
    ...(!isEmail && country ? { country } : {}),
    ...(isEmail ? {} : { via }),
    ...(!isEmail && consent ? { consent } : {}),
  };
}

export interface TimedSend {
  status: number;
  body: JsonBody | null;
  clock: EngineClock;
}

export interface ContactResendBody {
  challengeId: string;
  sessionId?: string;
  clientRequestId: string;
  /** "Text me instead": resend the same challenge's code by SMS. Never WhatsApp, which needs a fresh opt-in. */
  switchTo?: 'sms';
  /** A sessionless code's bearer, from the send that created it (4.9.0). Never with a session. */
  resendToken?: string;
  /** With `resendToken`: the length the send asked for, since Core reads a sessionless code's settings from the body. */
  codeLength?: number;
}

/** The header a sessionless code's status read carries its bearer in (never the URL, which proxies log). */
export const CHALLENGE_TOKEN_HEADER = 'X-Toden-Challenge-Token';

type Respond = <T>(res: Response) => Promise<T>;

const sendClocks = new WeakMap<object, EngineClock>();

export const ENGINE_FETCH_TIMEOUT_MS = 15_000;

const emptyClock = (receivedAtMs: number): EngineClock => ({ date: null, retryAfter: null, receivedAtMs });

/** The answer a thrown send error stands for: an HTTP refusal, or no answer at all. */
export function answerFromSendError(err: unknown, receivedAtMs: number): EngineAnswer {
  if (err instanceof VerificationApiError) {
    const clock = sendClocks.get(err) ?? emptyClock(receivedAtMs);
    return { kind: 'http', status: err.statusCode, body: err.body ?? null, clock, error: err };
  }
  return { kind: 'transport', clock: emptyClock(receivedAtMs), error: err };
}

/** A send's answer: the timed body, or what its thrown error stands for. */
export async function sendAnswerOf(call: Promise<TimedSend>, now: () => number): Promise<EngineAnswer> {
  try {
    const res = await call;
    return { kind: 'http', status: res.status, body: isObject(res.body) ? res.body : null, clock: res.clock, error: null };
  } catch (err) {
    return answerFromSendError(err, now());
  }
}

/** The answer when a resend or status call got nothing back. */
export const transportAnswer = (err: unknown, receivedAtMs: number): EngineAnswer => ({
  kind: 'transport',
  clock: emptyClock(receivedAtMs),
  error: err,
});

export function createContactEngineApi(
  base: string,
  headers: Record<string, string>,
  respond: Respond,
  now: () => number = Date.now,
) {
  const clockOf = (res: Response): EngineClock => ({
    date: res.headers?.get('date') ?? null,
    retryAfter: res.headers?.get('retry-after') ?? null,
    receivedAtMs: now(),
  });

  // The same init `request()` in api.ts builds, key for key; a GET may add its own headers (the bearer).
  const init = (body?: unknown, extra?: Record<string, string>): RequestInit =>
    body === undefined
      ? { headers: { ...headers, ...extra } }
      : { method: 'POST', body: JSON.stringify(body), headers: { ...headers, 'Content-Type': 'application/json' } };

  // A request that got no answer is on the journey, as api.ts `send` records it (4.5.0).
  const noAnswer = (err: unknown) => {
    if (isNetworkFailure(err)) recordJourneyEvent('network_error', networkErrorDetail(err));
  };

  /** fetch with the engine's deadline, held until the body has been read. Resend and status only. */
  async function timed<T>(
    path: string, body: unknown, read: (res: Response) => Promise<T>, journey = false, extra?: Record<string, string>,
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ENGINE_FETCH_TIMEOUT_MS);
    try {
      return await read(await fetch(`${base}${path}`, { ...init(body, extra), signal: controller.signal }));
    } catch (err) {
      // Our deadline, thrown as a dropped connection is, so every path words it as one.
      const thrown = controller.signal.aborted ? new TypeError('Network request timed out') : err;
      if (journey && !(thrown instanceof VerificationApiError)) noAnswer(thrown);
      throw thrown;
    } finally {
      clearTimeout(timer);
    }
  }

  const answer = (path: string, body?: unknown, journey = false, extra?: Record<string, string>): Promise<EngineAnswer> =>
    timed(path, body, async (res) => {
      const clock = clockOf(res);
      try {
        const data = await respond<unknown>(res);
        return { kind: 'http', status: res.status, body: isObject(data) ? data : null, clock, error: null };
      } catch (err) {
        if (err instanceof VerificationApiError) {
          return { kind: 'http', status: err.statusCode, body: err.body ?? null, clock, error: err };
        }
        throw err;
      }
    }, journey, extra);

  return {
    /** `POST /contact/send`, as `contactSend`, plus the answer's clock. */
    async contactSendTimed(body: ContactSendBody): Promise<TimedSend> {
      // No deadline: the send keeps 4.5.0's behaviour (round 3 decision 1).
      const res = await fetch(`${base}/contact/send`, init(body)).catch((err: unknown) => {
        noAnswer(err);
        throw err;
      });
      const clock = clockOf(res);
      try {
        const data = await respond<unknown>(res);
        return { status: res.status, body: isObject(data) ? data : null, clock };
      } catch (err) {
        if (err instanceof VerificationApiError) sendClocks.set(err, clock);
        throw err;
      }
    },

    /** `POST /contact/resend` (engine mode only). */
    contactResend(body: ContactResendBody): Promise<EngineAnswer> {
      // The person's tap: a resend with no answer is on the journey, as a legacy resend is.
      return answer('/contact/resend', body, true);
    },

    /**
     * `GET /contact/challenges/:id` (engine mode only), polled while delivery is open.
     * `challengeToken`: a sessionless code's bearer, sent in its header only.
     */
    contactChallengeStatus(challengeId: string, sessionId?: string, challengeToken?: string): Promise<EngineAnswer> {
      const query = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
      const extra = challengeToken ? { [CHALLENGE_TOKEN_HEADER]: challengeToken } : undefined;
      return answer(`/contact/challenges/${encodeURIComponent(challengeId)}${query}`, undefined, false, extra);
    },
  };
}

export type ContactEngineApi = ReturnType<typeof createContactEngineApi>;
