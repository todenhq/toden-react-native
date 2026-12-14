// ─── Why Core would not send a code, in words the person can act on ─────────
//
// Core refuses a send with 429 (`send_rate_limited`, or
// `session_verification_limit` for a caller that asks for it) and a `reason`;
// with a known wait it adds `retryAfterSeconds` to the body and a
// `Retry-After` header. "Too many codes requested" blamed the person for limits
// they did not hit (owner, 2026-12-10), so each reason gets its own words, in
// this order: a session limit, a limit of the organisation or the network, a
// known wait (a live countdown), the number's own limit, and anything else.
// The words that name "this number" are for the phone step only. Pure;
// mirrors the web SDK's lib/contact-rate-limit.ts and Flutter's
// config/contact_rate_limit.dart, pinned by
// sdk-flutter/test/contact_engine_vectors.json `rateLimits` and `waitPhrases`.

import { waitSeconds as countdownSeconds } from './resend-countdown';
import type { JsonBody } from './contact-engine-answer';
import type { EngineError } from './contact-engine-model';

export const RATE_LIMIT_KEYS = {
  session: 'contact.error.sessionCodeLimit',
  tryLater: 'contact.error.limitedTryLater',
  destination: 'contact.error.destinationLimit',
  unknown: 'contact.error.rateLimited',
} as const;

const SESSION_REASONS = new Set(['session_number_limit', 'session_dispatch_limit', 'session_reverification_limit']);
const TRY_LATER_REASONS = new Set(['org_limit', 'ip_limit', 'range_limit', 'budget_exhausted', 'managed_org_limit']);
const RATE_LIMIT_CODES = new Set(['send_rate_limited', 'session_verification_limit']);

/** The longest wait the SDK counts down; a longer or unreadable one reads as no known wait. */
export const MAX_RATE_LIMIT_WAIT_SECONDS = 3600;

/** Whether a refusal is one of Core's send limits (429). */
export const isRateLimitCode = (code: string | null | undefined): boolean => RATE_LIMIT_CODES.has(code ?? '');

function waitIn(value: unknown): number | null {
  const n = typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value.trim()) : value;
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= MAX_RATE_LIMIT_WAIT_SECONDS ? n : null;
}

/** The known wait in seconds: the body's `retryAfterSeconds` first (browsers rarely see the header), then `Retry-After`. */
export function rateLimitWaitSeconds(body: JsonBody | null | undefined, retryAfterHeader: string | null): number | null {
  return waitIn(body?.retryAfterSeconds) ?? waitIn(retryAfterHeader);
}

export interface RateLimitCopy {
  key: string;
  /** Seconds to count down before another send, or null when there is no countdown. */
  waitSeconds: number | null;
}

/** The words for a send limit, and the countdown when Core named a wait for this number. */
export function rateLimitCopy(
  reason: string | null,
  waitSeconds: number | null,
  channel: 'email' | 'phone',
): RateLimitCopy {
  // Core could not read its limits: an outage, not the person's doing, and no wait to count.
  if (reason === 'limits_unavailable') return { key: 'contact.error.generic', waitSeconds: null };
  if (reason && SESSION_REASONS.has(reason)) return { key: RATE_LIMIT_KEYS.session, waitSeconds: null };
  if (reason && TRY_LATER_REASONS.has(reason)) return { key: RATE_LIMIT_KEYS.tryLater, waitSeconds: null };
  const phone = channel === 'phone';
  if (waitSeconds !== null) return phone ? { key: waitPhrase(waitSeconds).key, waitSeconds } : { key: RATE_LIMIT_KEYS.tryLater, waitSeconds: null };
  if (reason === 'destination_limit') return { key: phone ? RATE_LIMIT_KEYS.destination : RATE_LIMIT_KEYS.tryLater, waitSeconds: null };
  return { key: RATE_LIMIT_KEYS.unknown, waitSeconds: null };
}

/** "30 seconds" or "2 minutes": seconds under a minute, else whole minutes rounded up. */
export function waitPhrase(seconds: number): { key: string; count: number } {
  if (seconds < 60) return { key: seconds === 1 ? 'contact.error.waitSecond' : 'contact.error.waitSeconds', count: seconds };
  const minutes = Math.ceil(seconds / 60);
  return { key: minutes === 1 ? 'contact.error.waitMinute' : 'contact.error.waitMinutes', count: minutes };
}

/** The error as it reads at `nowMs`: a known wait counts down in its words, and the error is gone once it is over. */
export function errorNow(error: EngineError | null, nowMs: number): { error: EngineError | null; waitSeconds: number | null; count?: number } {
  if (!error || error.waitUntilMs == null) return { error, waitSeconds: null };
  const left = countdownSeconds(Math.max(0, error.waitUntilMs - nowMs));
  if (left <= 0) return { error: null, waitSeconds: null };
  const phrase = waitPhrase(left);
  return { error: { ...error, key: phrase.key }, waitSeconds: left, count: phrase.count };
}
