import { VerificationApiError } from './api';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

// ---------------------------------------------------------------------------
// User-facing copy for the contact-verification send/check failures.
//
// Each message says what happened AND what to do next, because every one of
// these is recoverable and the user is mid-flow. A bare "something went wrong"
// on an expired code leaves them retyping the same dead digits.
// ---------------------------------------------------------------------------

/** A check's error code to the text key of its message. */
const CHECK_ERRORS: Record<string, string> = {
  invalid_code: 'contact.error.invalidCode',
  challenge_expired: 'contact.error.codeExpired',
  too_many_attempts: 'contact.error.tooManyAttempts',
  challenge_not_found: 'contact.error.codeInvalid',
};

/** A send's error code to the text key of its message. */
const SEND_ERRORS: Record<string, string> = {
  invalid_destination: 'contact.error.invalidDestination',
  send_rate_limited: 'contact.error.rateLimited',
  phone_country_not_supported: 'contact.error.countryNotSupported',
  send_failed: 'contact.error.sendFailed',
};

/** Core refused to send for the organisation's credit (402): nothing the person can fix now. */
export const CANNOT_SEND_NOW_KEY = 'contact.error.cannotSendNow';
export const cannotSendNowText = (orgName?: string | null, t: TextFn = defaultText): string =>
  orgName ? t(CANNOT_SEND_NOW_KEY, { orgName }) : t('contact.error.cannotSendNowNoName');
export const isOutOfCredit = (err: unknown): boolean =>
  err instanceof VerificationApiError && (err.code === 'insufficient_credits' || err.statusCode === 402);

function describe(err: unknown, map: Record<string, string>, t: TextFn): string {
  if (err instanceof VerificationApiError && err.code && map[err.code]) return t(map[err.code]!);
  if (map === SEND_ERRORS && isOutOfCredit(err)) return cannotSendNowText(null, t);
  if (err instanceof TypeError) return t('contact.error.network');
  return t('contact.error.generic');
}

/**
 * A workflow that takes work addresses only refuses a free-provider one with
 * `invalid_destination` and this reason; an older server sends no reason.
 */
const CORPORATE_EMAIL_REQUIRED = 'contact.error.corporateEmailRequired';

export const describeSendError = (err: unknown, t: TextFn = defaultText): string =>
  err instanceof VerificationApiError &&
  err.code === 'invalid_destination' &&
  err.body?.reason === 'corporate_email_required'
    ? t(CORPORATE_EMAIL_REQUIRED)
    : describe(err, SEND_ERRORS, t);
export const describeCheckError = (err: unknown, t: TextFn = defaultText): string =>
  describe(err, CHECK_ERRORS, t);

/**
 * Attempts left after a wrong code, when the server reports it.
 *
 * Showing the count is what stops a user burning the whole budget guessing —
 * absent it they have no signal that the code is about to die.
 */
export function attemptsRemaining(err: unknown): number | undefined {
  if (!(err instanceof VerificationApiError)) return undefined;
  const value = err.body?.attemptsRemaining;
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/**
 * Is the code the check was for used up? Either the wrong guess spent its
 * last attempt (`invalid_code` with `attemptsRemaining: 0`), or a check on an
 * already used-up code was refused (`too_many_attempts`). No further guess on
 * it can succeed, so the field is disabled until a new code is sent.
 */
export function isCodeUsedUp(err: unknown): boolean {
  if (!(err instanceof VerificationApiError)) return false;
  if (err.code === 'too_many_attempts') return true;
  return err.code === 'invalid_code' && attemptsRemaining(err) === 0;
}

/** The message a used-up code shows, whichever signal said so. */
export const codeUsedUpMessage = (t: TextFn = defaultText): string => t(CHECK_ERRORS.too_many_attempts!);

/** The same, in English. */
export const CODE_USED_UP_MESSAGE = codeUsedUpMessage();
