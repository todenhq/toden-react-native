// ─── Going back from a refused submission ────────────────────────────────────
//
// Mirrors the Flutter SDK's config/submit_recovery.dart and the web SDK's
// lib/submit-recovery.ts. The three must change together: the same
// refusal has to land the applicant on the same step on every platform.
//
// A refused submission used to end on an error with only Close, while its
// own message said "go back and upload them". Closing lost the application. Most refusals are
// about something the applicant can fix (a missing document, a required
// field), so the error screen offers Go back to the step that owns it, and the
// flow resubmits when they return to the end.
import { VerificationApiError } from '../services/api';
import type { VerificationStep } from '../types/config';

/** The step that owns each refusal the server names. Add-only. */
const STEP_FOR_CODE: Readonly<Record<string, VerificationStep>> = {
  missing_documents: 'business-documents',
  missing_company_info: 'business-details',
  key_people_required: 'business-key-people',
  missing_supporting_documents: 'supporting-documents',
  questionnaire_invalid: 'questionnaire',
  proof_of_address_required: 'proof-of-address',
  // 'address-collection' is the PIN step.
  address_collection_required: 'address-collection',
  missing_address_fields: 'address-collection',
  address_book_reuse_invalid: 'address-collection',
  address_book_reuse_stale: 'address-collection',
  // The bank account step (config/bankAccount.ts).
  bank_account_required: 'bank-account',
  invalid_bank_account: 'bank-account',
  bank_account_country_mismatch: 'bank-account',
  unknown_bank: 'bank-account',
  bank_account_id_number_required: 'bank-account',
  bank_account_registration_number_required: 'bank-account',
};

/** A capture the server could not accept, by the key it names. */
const STEP_FOR_MEDIA_KEY: Readonly<Record<string, VerificationStep>> = {
  documentFront: 'document-capture',
  documentBack: 'document-capture',
  selfie: 'liveness',
  livenessVideo: 'liveness',
  livenessDepth: 'liveness',
  proofOfAddress: 'proof-of-address',
  addressPhoto: 'address-entrance',
};

/** Refusals going back cannot fix: nothing the applicant entered is wrong. */
const NOT_RECOVERABLE = new Set([
  'invalid_api_key',
  'insufficient_credits',
  'feature_disabled',
  'business_not_approved',
  'rate_limited',
  // Cancelled by the organisation: nothing the applicant changes reopens it.
  'session_cancelled',
  // A repeat the workflow refuses: the earlier verification stands.
  'already_verified',
  'verification_pending',
]);

const has = (map: Readonly<Record<string, VerificationStep>>, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(map, key);

/** One ID's photo or recording on a multi-ID submission: `multiId<n>Front`,
 *  `multiId<n>BackVideo` and so on, `n` its 0-based place in `idChecks`. */
const ID_CHECK_MEDIA_KEY = /^multiId([0-9]+)(Front|Back)(?:Video)?$/;

/** The ID a refused photo belongs to on a multi-ID run, as the server names it. */
export interface RefusedIdCheck {
  /** 0-based, in pick order. */
  index: number;
  side: 'front' | 'back';
}

/**
 * The ID check a refusal names: the server's `idCheckIndex` and `side`, else
 * read off a `multiId<n>Front|Back` media key. Null when it names none (a
 * single-ID capture, or a server from before it named the ID).
 */
export function refusedIdCheckOf(body: Record<string, unknown> | null | undefined): RefusedIdCheck | null {
  const index = body?.idCheckIndex;
  const side = body?.side;
  if (typeof index === 'number' && Number.isInteger(index) && index >= 0 && (side === 'front' || side === 'back')) {
    return { index, side };
  }
  const match = typeof body?.mediaKey === 'string' ? ID_CHECK_MEDIA_KEY.exec(body.mediaKey) : null;
  return match ? { index: Number(match[1]), side: match[2] === 'Front' ? 'front' : 'back' } : null;
}

/** The step that owns a refused capture's key. */
function stepForMediaKey(mediaKey: string): VerificationStep | undefined {
  if (has(STEP_FOR_MEDIA_KEY, mediaKey)) return STEP_FOR_MEDIA_KEY[mediaKey];
  return ID_CHECK_MEDIA_KEY.test(mediaKey) ? 'document-capture' : undefined;
}

/**
 * Where Go back should land for a refusal, or null when going back cannot
 * help. A named step is used only when this flow contains it; anything else
 * lands on the last step before submission, so the applicant can still walk
 * back through what they entered.
 */
export function recoveryStepFor(
  serverCode: string,
  order: readonly VerificationStep[],
  opts: { mediaKey?: string | null } = {},
): VerificationStep | null {
  if (NOT_RECOVERABLE.has(serverCode)) return null;
  const mediaKey = opts.mediaKey;
  const named = has(STEP_FOR_CODE, serverCode)
    ? STEP_FOR_CODE[serverCode]
    : serverCode === 'invalid_media' && mediaKey
      ? stepForMediaKey(mediaKey)
      : undefined;
  if (named && order.includes(named)) return named;
  const end = order.indexOf('submitted');
  if (end > 0) return order[end - 1] ?? null;
  return null;
}

/**
 * The SERVER's refusal code and the capture it names, read off the raw API
 * error (never the mapped client code, which folds most refusals into
 * `unknown`). Null for anything that is not a server refusal. A 401 is read as
 * `invalid_api_key` and a 402 as `insufficient_credits` whatever the body says,
 * as the Flutter client does.
 */
export function serverRefusalOf(
  err: unknown,
): { code: string; mediaKey: string | null; idCheck: RefusedIdCheck | null } | null {
  if (!(err instanceof VerificationApiError)) return null;
  const code =
    err.statusCode === 401
      ? 'invalid_api_key'
      : err.statusCode === 402
        ? 'insufficient_credits'
        : err.code ?? 'unknown';
  const mediaKey = typeof err.body?.mediaKey === 'string' ? err.body.mediaKey : null;
  return { code, mediaKey, idCheck: code === 'invalid_media' ? refusedIdCheckOf(err.body) : null };
}

/**
 * The server refused the saved address picked from the Toden address book
 * (its grant spent or expired, or its presence verdict too old for this
 * check). Recovered in-flow: the offer comes back over the address step.
 */
export function addressBookReuseRefusal(err: unknown): boolean {
  const code = serverRefusalOf(err)?.code;
  return code === 'address_book_reuse_invalid' || code === 'address_book_reuse_stale';
}
