// ---------------------------------------------------------------------------
// mapToVerificationError — turn a raw network/API error into a typed VerificationError
//
// Used at every server call site (upload, verify) so the `onError` callback
// always receives a documented, typed `code`. Mirrors the web SDK's
// `lib/errors.ts` and the Flutter SDK's `verification_error_mapper.dart` so all
// platforms surface the same codes.
// ---------------------------------------------------------------------------

import { VerificationApiError } from './api';
import { VerificationError, type VerificationErrorCode } from '../types/verification';
import { cancelledRefusalOf } from '../lib/session-cancelled';
import { declinedRefusalOf, declinedScreenCopy } from '../lib/session-declined';
import { REPEAT_REFUSAL_MESSAGE_KEYS, repeatRefusalOf, type RepeatRefusal } from '../lib/repeat-refusal';
import { BUSINESS_DOCUMENT_LABELS } from '../config/businessSteps';
import { businessDocumentGroupTitle } from '../config/businessDocumentGroups';
import type { BusinessDocumentKey } from '../types/business';
import { recordJourneyEvent } from '../lib/step-log';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

/** Which operation failed — picks the fallback code for non-HTTP failures. */
export type ErrorContext = 'upload' | 'verify';

/** Errors recorded as their own journey events (camera, uploads, network), not again as `error_shown`. */
const ERRORS_RECORDED_ELSEWHERE: ReadonlySet<string> = new Set(['camera_permission_denied', 'upload_failed', 'network_error']);

/**
 * Invokes the consumer's `onError` handler defensively — a handler that throws
 * must never crash the SDK flow. Swallows the throw and warns instead.
 */
export function safeReportError(
  onError: ((error: VerificationError) => void) | undefined,
  error: VerificationError,
): void {
  // What the person was shown, by code (drop-off insights), whether or not the
  // app listens. Codes another event already says better are left out.
  if (!ERRORS_RECORDED_ELSEWHERE.has(error.code)) recordJourneyEvent('error_shown', error.code);
  if (!onError) return;
  try {
    onError(error);
  } catch (err) {
    if (typeof console !== 'undefined') {
      console.warn('[Verification] onError handler threw and was ignored:', err);
    }
  }
}

function toNum(v: unknown): number | undefined {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') {
    const n = parseFloat(v);
    return Number.isNaN(n) ? undefined : n;
  }
  return undefined;
}

/**
 * The `onError` report for a refused repeat (lib/repeat-refusal.ts): its own
 * code, the words the screen shows, and the earlier verification's id when
 * the server named it.
 */
export function repeatRefusalError(refusal: RepeatRefusal, t: TextFn = defaultText): VerificationError {
  const details = refusal.verificationId ? { verificationId: refusal.verificationId } : undefined;
  // The server's own sentence for the app; the screen keeps the SDK's words.
  return new VerificationError(refusal.code, refusal.message ?? t(REPEAT_REFUSAL_MESSAGE_KEYS[refusal.code]), details);
}

/**
 * Maps an unknown error thrown by the API client to a typed {@link VerificationError}
 * with a user-facing message. `context` selects the fallback code when the
 * failure isn't a specific HTTP status (a bare network failure during an upload
 * becomes `upload_failed`, during verify becomes `network_error`).
 */
export function mapToVerificationError(
  err: unknown,
  context: ErrorContext,
  t: TextFn = defaultText,
): VerificationError {
  if (err instanceof VerificationApiError) {
    // A cancelled session is terminal until an admin uncancels it, so it gets
    // its own code rather than a generic "try again" one.
    const cancelled = cancelledRefusalOf(err, t);
    if (cancelled) return new VerificationError('session_cancelled', cancelled.message);
    // A declined session is terminal too: every later request is refused.
    const declined = declinedRefusalOf(err);
    if (declined) {
      return new VerificationError('session_declined', declinedScreenCopy({ ...declined, channel: null }, t).body);
    }
    // A refused repeat is terminal too: starting again cannot succeed.
    const repeat = repeatRefusalOf(err);
    if (repeat) return repeatRefusalError(repeat, t);
    if (err.statusCode === 401) {
      return new VerificationError('invalid_api_key', t('general.error.invalidApiKey'));
    }
    if (err.statusCode === 402) {
      const body = err.body ?? {};
      const required = toNum(body.required);
      const balance = toNum(body.balance);
      const currency = typeof body.currency === 'string' ? body.currency : undefined;
      const message =
        required !== undefined && balance !== undefined
          ? t('general.error.insufficientCreditsAmounts', {
              required: required.toFixed(2),
              balance: balance.toFixed(2),
            })
          : t('general.error.insufficientCredits');
      return new VerificationError('insufficient_credits', message, { required, balance, currency });
    }
    if (err.statusCode === 403) {
      const feature = typeof err.body?.feature === 'string' ? err.body.feature : null;
      const message =
        err.code === 'id_type_not_allowed'
          ? t('general.error.idTypeNotAllowed')
          : feature === 'document_verification'
            ? t('general.error.documentVerificationDisabled')
            : feature === 'gov_db_check'
              ? t('general.error.govDbCheckDisabled')
              : err.message || t('general.error.featureDisabled');
      return new VerificationError('feature_disabled', message);
    }
    // Nothing came back at all — DNS, routing, a refused connection. Kept
    // SEPARATE from a 5xx: telling somebody the server errored when their
    // request never arrived sends them looking through server logs for a
    // request that was never made.
    if (err.statusCode === 0) {
      // No session would start, and this flow cannot submit without one
      // (store/session.ts): its own words, under the network code.
      if (err.code === 'session_unavailable') return new VerificationError('network_error', err.message);
      const code: VerificationErrorCode = context === 'upload' ? 'upload_failed' : 'network_error';
      return new VerificationError(code, t('general.error.unreachable'));
    }
    if (err.statusCode >= 500) {
      // Transient server error that survived retries — the request DID arrive.
      const code: VerificationErrorCode = context === 'upload' ? 'upload_failed' : 'network_error';
      return new VerificationError(code, t('general.error.server'));
    }
    // The reference names a record of the other type (a business flow naming
    // a person, or the reverse): a configuration problem, not a retry. Mirrors
    // the web SDK's CODED_ERRORS.
    if (err.code === 'entity_type_mismatch') {
      return new VerificationError('invalid_workflow', t('general.error.entityTypeMismatch'));
    }
    // 422 missing_documents: name what is missing rather than passing the
    // server's message through, which names raw document keys. A server that
    // asks one document per group names the groups; an older one names each
    // document. Mirrors the web SDK's lib/errors.ts.
    if (err.code === 'missing_documents') {
      return new VerificationError('unknown', missingDocumentsMessage(err.body, t));
    }
    // Other 4xx — pass the server message through under the context's code.
    const code: VerificationErrorCode = context === 'upload' ? 'upload_failed' : 'unknown';
    return new VerificationError(code, err.message);
  }
  // fetch() throws a TypeError on network failure (offline / DNS).
  if (err instanceof TypeError) {
    return new VerificationError('network_error', t('general.error.network'));
  }
  const code: VerificationErrorCode = context === 'upload' ? 'upload_failed' : 'unknown';
  return new VerificationError(code, err instanceof Error ? err.message : t('general.error.unknown'));
}

function missingDocumentsMessage(body: Record<string, unknown> | undefined, t: TextFn): string {
  const strings = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  const groupLabels = strings(body?.missingGroups).flatMap((key) => businessDocumentGroupTitle(key) ?? []);
  const labels = groupLabels.length > 0
    ? groupLabels
    : strings(body?.missing).map((key) => BUSINESS_DOCUMENT_LABELS[key as BusinessDocumentKey] ?? key);
  return labels.length > 0
    ? t('general.error.missingDocumentsNamed', { documents: labels.join(', ') })
    : t('general.error.missingDocuments');
}
