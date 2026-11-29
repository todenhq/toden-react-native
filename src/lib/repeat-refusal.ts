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
// applicant through capture steps the server will refuse at submit. Pure and
// import-free so every call site reads the refusal the same way.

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

/** UK English, no em dashes. */
export const REPEAT_REFUSAL_TITLES: Readonly<Record<RepeatRefusalCode, string>> = {
  already_verified: "You're already verified",
  verification_pending: "We're still checking your details",
};

/**
 * The screen's description. Always the SDK's own: the server's sentence for an
 * approval repeats the title word for word ("You're already verified."), so it
 * goes to the app through onError and the screen keeps words that add to the
 * title. Also the onError message when the server sent none.
 */
export const DEFAULT_REPEAT_REFUSAL_MESSAGES: Readonly<Record<RepeatRefusalCode, string>> = {
  already_verified: "You've already completed this verification. There's nothing more to do.",
  verification_pending: "Your earlier verification is still being checked, so there's no need to start again.",
};

/** The still-being-checked track: received, being checked now, then the result. */
export const PENDING_TRACK: ReadonlyArray<{ stage: string; title: string; caption: string }> = [
  { stage: 'Done', title: 'Details received', caption: 'We have everything we need from you.' },
  { stage: 'Now', title: 'Being checked', caption: 'This can take a little while.' },
  { stage: 'Next', title: "You'll hear back", caption: "We'll let you know the result." },
];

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
export function repeatRefusalScreenCopy(refusal: RepeatRefusal): {
  title: string;
  body: string;
  tone: 'success' | 'neutral';
} {
  return {
    title: REPEAT_REFUSAL_TITLES[refusal.code],
    body: DEFAULT_REPEAT_REFUSAL_MESSAGES[refusal.code],
    tone: refusal.code === ALREADY_VERIFIED_CODE ? 'success' : 'neutral',
  };
}
