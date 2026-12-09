// ─── A repeat the workflow refuses ───────────────────────────────────────────
//
// A workflow can refuse a second verification for someone already verified on
// it (on by default in Live). Both /session/start and /verify then answer
// `409 { error: 'already_verified', message, verificationId, status:
// 'approved' }`, or `409 { error: 'verification_pending', message,
// verificationId, status: 'processing' | 'in_review' }` while the earlier one
// is still being checked.
//
// Parallel to a cancelled session (lib/session-cancelled.ts): starting again
// can never succeed, so the SDK stops on a terminal screen with one Close,
// never on a "something went wrong, try again" one, and never walks the
// applicant through capture steps the server will refuse at submit. Pure so
// every call site reads the refusal the same way.

import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

export const ALREADY_VERIFIED_CODE = 'already_verified';
export const VERIFICATION_PENDING_CODE = 'verification_pending';

export type RepeatRefusalCode = typeof ALREADY_VERIFIED_CODE | typeof VERIFICATION_PENDING_CODE;

/** What the store keeps about a refused repeat. */
export interface RepeatRefusal {
  code: RepeatRefusalCode;
  /** The server's own sentence, or null when it sent none. */
  message: string | null;
  /** The earlier verification the refusal names, or null when absent. */
  verificationId: string | null;
}

/** The title's text key, by code. */
const TITLE_KEYS: Readonly<Record<RepeatRefusalCode, string>> = {
  already_verified: 'general.alreadyVerified.title',
  verification_pending: 'general.verificationPending.title',
};

/** The description's text key, by code. */
export const REPEAT_REFUSAL_MESSAGE_KEYS: Readonly<Record<RepeatRefusalCode, string>> = {
  already_verified: 'general.alreadyVerified.description',
  verification_pending: 'general.verificationPending.description',
};

/** UK English, no em dashes. */
export const REPEAT_REFUSAL_TITLES: Readonly<Record<RepeatRefusalCode, string>> = {
  already_verified: defaultText(TITLE_KEYS.already_verified),
  verification_pending: defaultText(TITLE_KEYS.verification_pending),
};

/**
 * The screen's description. Always the SDK's own: the server's sentence for an
 * approval repeats the title word for word ("You're already verified."), so it
 * goes to the app through onError and the screen keeps words that add to the
 * title. Also the onError message when the server sent none.
 */
export const DEFAULT_REPEAT_REFUSAL_MESSAGES: Readonly<Record<RepeatRefusalCode, string>> = {
  already_verified: defaultText(REPEAT_REFUSAL_MESSAGE_KEYS.already_verified),
  verification_pending: defaultText(REPEAT_REFUSAL_MESSAGE_KEYS.verification_pending),
};

/** The still-being-checked track: received, being checked now, then the result. */
export function pendingTrack(t: TextFn = defaultText): ReadonlyArray<{ stage: string; title: string; caption: string }> {
  return [
    {
      stage: t('general.verificationPending.track.received.stage'),
      title: t('general.verificationPending.track.received.title'),
      caption: t('general.verificationPending.track.received.caption'),
    },
    {
      stage: t('general.verificationPending.track.checking.stage'),
      title: t('general.verificationPending.track.checking.title'),
      caption: t('general.verificationPending.track.checking.caption'),
    },
    {
      stage: t('general.verificationPending.track.result.stage'),
      title: t('general.verificationPending.track.result.title'),
      caption: t('general.verificationPending.track.result.caption'),
    },
  ];
}

/** The track in English. */
export const PENDING_TRACK = pendingTrack();

function isRepeatRefusalCode(code: unknown): code is RepeatRefusalCode {
  return code === ALREADY_VERIFIED_CODE || code === VERIFICATION_PENDING_CODE;
}

function trimmed(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/**
 * The refused repeat an API failure carries, or null when it is anything else.
 * Read off the server's own code, never the status alone (a 409 also means
 * other things), and structurally (a VerificationApiError carries `code` and
 * `body`), so it never depends on which copy of the error class a caller holds.
 */
export function repeatRefusalOf(err: unknown): RepeatRefusal | null {
  if (err === null || typeof err !== 'object') return null;
  const { code, body } = err as {
    code?: unknown;
    body?: { message?: unknown; verificationId?: unknown } | null;
  };
  if (!isRepeatRefusalCode(code)) return null;
  return { code, message: trimmed(body?.message), verificationId: trimmed(body?.verificationId) };
}

/** The terminal screen's words and tone (the SDK's own words, see above). */
export function repeatRefusalScreenCopy(
  refusal: RepeatRefusal,
  t: TextFn = defaultText,
): {
  title: string;
  body: string;
  tone: 'success' | 'neutral';
} {
  return {
    title: t(TITLE_KEYS[refusal.code]),
    body: t(REPEAT_REFUSAL_MESSAGE_KEYS[refusal.code]),
    tone: refusal.code === ALREADY_VERIFIED_CODE ? 'success' : 'neutral',
  };
}
