// ─── What each refusal means for the contact step ────────────────────────────
//
// The resend refusal table of design M5 1.2, as data: a server error code (and,
// for `send_rate_limited`, its reason) to the change it makes, the alert key,
// the local wait and the step outputs. Plus the send refusal rule: only an
// `invalid_destination` with an engine reason is engine copy; every other
// send refusal keeps today's describer, so the first send reads as 4.5.0.

import { ENGINE_REASONS, errorCodeOf, stringField, type EngineAnswer, type JsonBody } from './contact-engine-answer';
import { WHATSAPP_NOTICE_REFUSED_KEY, WHATSAPP_UNAVAILABLE_KEY } from '../config/whatsapp-optin';
import { CANNOT_SEND_NOW_KEY } from '../services/contactErrors';
import { isRateLimitCode, rateLimitCopy, rateLimitWaitSeconds } from './contact-rate-limit';
import type { Block, EngineContext, EngineEffect, EngineError } from './contact-engine-model';

export interface RefusalRule {
  /** Only this HTTP status carries the meaning (a 404 `feature_unavailable`, a 503). */
  status?: number;
  /** The engine was switched off mid-challenge: back to today's resend. */
  legacy?: boolean;
  /** The challenge is gone: hide resend, and the primary sends a fresh code. */
  gone?: boolean;
  block?: Block;
  errorKey?: string;
  /** Show the server's `message` (behind a customer override) for this key. */
  serverMessage?: boolean;
  wait?: 'retryAfter' | 'rateLimited' | 'catchAll';
  /** A send limit's known wait (Core's `retryAfterSeconds` or `Retry-After`): Resend counts down to it. */
  waitSeconds?: number | null;
  /** `resend_too_soon`: its `resendAvailableAt` resets the countdown. */
  takeResendAt?: boolean;
  /** `send_in_progress`: a code is on its way; poll until it settles. */
  inProgress?: boolean;
  /** `send_failed`: store the delivery the body carries. */
  takeDelivery?: boolean;
  effect?: EngineEffect;
  poll?: 'start' | 'stop';
}

const GENERIC = 'contact.error.generic';

const BY_CODE = new Map<string, RefusalRule>([
  ['feature_unavailable', { status: 404, legacy: true, effect: 'fallbackSend', poll: 'stop' }],
  ['challenge_not_found', { status: 404, gone: true, errorKey: 'contact.error.codeInvalid', poll: 'stop' }],
  ['challenge_verified', { gone: true, errorKey: 'contact.error.codeAlreadyUsed', poll: 'stop' }],
  ['challenge_expired', { gone: true, errorKey: 'contact.error.codeExpired', poll: 'stop', effect: 'freshSend' }],
  ['resend_too_soon', { takeResendAt: true, wait: 'retryAfter' }],
  ['resend_limit_reached', { block: 'limit' }],
  ['resend_paused', { block: 'paused' }],
  ['send_in_progress', { inProgress: true, poll: 'start' }],
  ['send_failed', { status: 502, takeDelivery: true, errorKey: 'contact.error.sendFailed' }],
  [
    'engine_unavailable',
    { status: 503, wait: 'retryAfter', errorKey: 'contact.error.engineUnavailable', serverMessage: true },
  ],
]);

/** Anything else from Core (400 `invalid_request`, 401, 403, other 409s, a 5xx naming an error). */
const CATCH_ALL: RefusalRule = { errorKey: GENERIC, wait: 'catchAll' };

export function resendRefusalRule(status: number, body: JsonBody, retryAfter: string | null = null): RefusalRule {
  const code = errorCodeOf(body);
  const reason = stringField(body, 'reason');
  if (isRateLimitCode(code)) {
    // The day's budget does not come back today: hide resend, no alert.
    if (reason === 'budget_exhausted') return { block: 'paused' };
    // The limits could not be read: an outage, not the person's doing.
    if (reason === 'limits_unavailable') return { errorKey: GENERIC, wait: 'rateLimited' };
    // Resend counts Core's wait down itself, so the words name no time: one timer on screen.
    const known = rateLimitCopy(reason, rateLimitWaitSeconds(body, retryAfter), 'phone').waitSeconds;
    return { errorKey: rateLimitCopy(reason, null, 'phone').key, wait: 'rateLimited', waitSeconds: known };
  }
  if (code === 'invalid_destination' && status === 400 && reason !== null && ENGINE_REASONS[reason]) {
    return { block: 'destination', errorKey: ENGINE_REASONS[reason], serverMessage: true };
  }
  const rule = code === null ? undefined : BY_CODE.get(code);
  if (rule && (rule.status === undefined || rule.status === status)) return rule;
  return CATCH_ALL;
}

const legacyError = (key: string, cause: unknown): EngineError => ({ key, source: 'legacy', serverMessage: null, cause });

/**
 * The alert for a refused (or unanswered) send. The key is the web catalogue
 * key; a `legacy` source keeps today's describer for the words.
 */
export function sendRefusalError(answer: EngineAnswer, ctx: EngineContext): EngineError {
  if (answer.kind === 'transport') return legacyError('contact.error.network', answer.error);
  const body = answer.body;
  const code = errorCodeOf(body);
  if (code === 'invalid_destination') {
    const reason = stringField(body, 'reason');
    if (ctx.contactChannel === 'phone' && reason !== null && ENGINE_REASONS[reason]) {
      return { key: ENGINE_REASONS[reason]!, source: 'engine', serverMessage: stringField(body, 'message'), cause: answer.error };
    }
    const key = reason === 'corporate_email_required' ? 'contact.error.corporateEmailRequired' : 'contact.error.invalidDestination';
    return legacyError(key, answer.error);
  }
  // An unpriced country (422): Core's own sentence, under the country copy key.
  if (code === 'phone_country_not_supported' && answer.status === 422 && ctx.contactChannel === 'phone') {
    return { key: 'contact.error.countryNotSupported', source: 'engine', serverMessage: stringField(body, 'message'), cause: answer.error };
  }
  if (code === 'send_failed') return legacyError('contact.error.sendFailed', answer.error);
  // The organisation's credit ran out (402): a calm alert that names who to contact.
  if (code === 'insufficient_credits' || answer.status === 402) return { key: CANNOT_SEND_NOW_KEY, source: 'engine', serverMessage: null, cause: answer.error };
  // A WhatsApp-only workflow while Core cannot send by WhatsApp (422).
  if (code === 'whatsapp_unavailable') return { key: WHATSAPP_UNAVAILABLE_KEY, source: 'engine', serverMessage: null, cause: answer.error };
  // Core no longer takes the notice the person saw (400): the step offers SMS when it has it.
  if (code === 'consent_notice_retired' || code === 'consent_notice_unknown') {
    return { key: WHATSAPP_NOTICE_REFUSED_KEY, source: 'engine', serverMessage: null, cause: answer.error };
  }
  // A send limit (429): words for why, and a countdown when Core named the wait (lib/contact-rate-limit.ts).
  if (answer.status === 429 && isRateLimitCode(code)) {
    const copy = rateLimitCopy(stringField(body, 'reason'), rateLimitWaitSeconds(body, answer.clock.retryAfter), ctx.contactChannel);
    const waitUntilMs = copy.waitSeconds === null ? null : answer.clock.receivedAtMs + copy.waitSeconds * 1000;
    return { key: copy.key, source: 'engine', serverMessage: null, cause: answer.error, waitUntilMs };
  }
  return legacyError(GENERIC, answer.error);
}
