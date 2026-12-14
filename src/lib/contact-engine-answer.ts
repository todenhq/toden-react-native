// ─── The phone code engine's answers, read at the edge ───────────────────────
//
// Core's code engine (v2) adds a `delivery` object to a phone send answer.
// Its presence, and nothing else, is what puts the contact step in engine mode
// for that challenge; an answer without it is today's behaviour, byte for byte,
// unless it is a sessionless send carrying `resendToken` (4.9.0), which opens it too.
// Everything the engine reducer reads from a body goes through the guards
// here, so no cast reaches past this file. Mirrors the web SDK's
// lib/contact-engine-answer.ts and Flutter's config/contact_engine_answer.dart.

export type DeliveryStatus = 'pending' | 'accepted' | 'unknown' | 'failed';

export type JsonBody = Record<string, unknown>;

/** Header values as received; `receivedAtMs` is the LOCAL clock at the answer. */
export interface EngineClock {
  date: string | null;
  retryAfter: string | null;
  receivedAtMs: number;
}

/** One answer from a contact call: an HTTP answer (any status), or none at all. */
export type EngineAnswer =
  | { kind: 'http'; status: number; body: JsonBody | null; clock: EngineClock; error: unknown | null }
  | { kind: 'transport'; clock: EngineClock; error: unknown };

/**
 * When the next code can be asked for. Absent (`undefined`) is not null:
 * absent means "ready" (the server's 429 is the authority), null means no
 * further code can be sent at all.
 */
export type ResendAt = string | null | undefined;

export interface Delivery {
  status: DeliveryStatus;
  /** Can go DOWN (an open attempt can settle as not called): never a freshness counter. */
  sendCount: number | null;
  resendAt: ResendAt;
  /**
   * Why Core says the delivery failed for good (`delivery.reason`): today only
   * `sms_fallback_refused`, a WhatsApp code whose SMS fallback was refused. Null when absent.
   */
  reason?: string | null;
}

const STATUSES: readonly DeliveryStatus[] = ['pending', 'accepted', 'unknown', 'failed'];

/** The `invalid_destination` reasons whose server message the SDK shows. */
export const ENGINE_REASONS: Readonly<Record<string, string>> = {
  country_not_supported: 'contact.error.countryNotSupported',
  number_type_not_supported: 'contact.error.numberTypeNotSupported',
};

export function isObject(value: unknown): value is JsonBody {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export const stringField = (body: JsonBody | null | undefined, key: string): string | null => {
  const value = body?.[key];
  return typeof value === 'string' ? value : null;
};

/** The server's error code, when the body names one. */
export const errorCodeOf = (body: JsonBody | null | undefined): string | null => stringField(body, 'error');

/** The whole engine test: the body carries a `delivery` object. */
export function isEngineAnswer(body: unknown): body is JsonBody {
  return isObject(body) && isObject(body.delivery);
}

/** The shape Core gives a sessionless code's bearer (`resendToken`, Core PR #873). */
const RESEND_TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

/**
 * The bearer a sessionless send handed out, when the body carries a well-formed one. Only the send that
 * created the code carries it; a repeat of that send does not. Held in memory by the driver, never in state.
 */
export function resendTokenOf(body: unknown): string | null {
  if (!isObject(body)) return null;
  const token = body.resendToken;
  return typeof token === 'string' && RESEND_TOKEN.test(token) ? token : null;
}

/**
 * A sessionless send's answer that opens the engine (4.9.0): no `delivery` (Core gives none without a
 * session), but a challenge and its bearer, which unlocks resend, "Text me instead" and the delivery reads.
 */
export function isSessionlessEngineAnswer(body: unknown): body is JsonBody {
  return isObject(body) && !isObject(body.delivery) && typeof body.challengeId === 'string' && resendTokenOf(body) !== null;
}

/** A first send Core accepted but could not deliver: a challenge to adopt. */
export function isEngineSendFailure(status: number, body: JsonBody | null): boolean {
  return (
    status === 502 &&
    errorCodeOf(body) === 'send_failed' &&
    typeof body?.challengeId === 'string' &&
    isObject(body.delivery)
  );
}

function resendAtOf(value: unknown): ResendAt {
  if (typeof value === 'string' || value === null) return value;
  return undefined;
}

/** The delivery an engine body carries (call only when `isEngineAnswer`). */
export function deliveryFrom(body: JsonBody): Delivery {
  const raw = isObject(body.delivery) ? body.delivery : {};
  const status = STATUSES.find((s) => s === raw.status) ?? 'unknown';
  const count = raw.sendCount;
  const sendCount = typeof count === 'number' && Number.isFinite(count) ? count : null;
  // The delivery's own time wins; the top-level copy only when the key is absent.
  const resendAt =
    'resendAvailableAt' in raw
      ? resendAtOf(raw.resendAvailableAt)
      : 'resendAvailableAt' in body
        ? resendAtOf(body.resendAvailableAt)
        : undefined;
  const reason = typeof raw.reason === 'string' && raw.reason !== '' ? raw.reason : null;
  return { status, sendCount, resendAt, reason };
}

export function codeLengthFrom(body: JsonBody): number | null {
  const value = body.codeLength;
  return typeof value === 'number' && Number.isInteger(value) ? value : null;
}

/** What the header names: the server's channel, or the one the person picked. */
export type EngineChannel = 'sms' | 'whatsapp' | 'requested';

/** `sms` and sandbox `test` read as SMS; anything unknown keeps the picked channel. */
export function channelFromServer(raw: unknown): EngineChannel {
  if (raw === 'sms' || raw === 'test') return 'sms';
  if (raw === 'whatsapp') return 'whatsapp';
  return 'requested';
}

/** A refusal that ends the flow; the step's own helper handles the screen. */
export const endsSession = (body: JsonBody | null): boolean => {
  const code = errorCodeOf(body);
  return code === 'session_declined' || code === 'session_cancelled';
};
