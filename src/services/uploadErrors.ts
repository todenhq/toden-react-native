import { VerificationApiError } from './api';
import { uploadHint } from '../config/uploadLimits';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

// ---------------------------------------------------------------------------
// Why an upload failed, in words the person can act on.
//
// Every upload used to fail as "we could not upload that document", which tells
// the applicant nothing about whether to pick a smaller file, a different
// format, or simply try again on better signal. The server already says which
// it is; this reads its answer and hands back the sentence that matches.
// ---------------------------------------------------------------------------

/**
 * The upload refusal for a PDF that needs a password to open. The server
 * answers 400 with this `code` beside its English sentence; the SDK shows its
 * own, translated, wording instead.
 */
export const PDF_PASSWORD_PROTECTED = 'pdf_password_protected';

/** Whether an upload was refused because the PDF is locked with a password. */
export function isPdfPasswordProtected(error: unknown): boolean {
  return error instanceof VerificationApiError && error.body?.code === PDF_PASSWORD_PROTECTED;
}

/**
 * What a failed document upload says where the file was picked: the locked-PDF
 * sentence when that was the refusal, else the step's own [fallback].
 */
export function uploadRefusalText(error: unknown, fallback: string, t: TextFn = defaultText): string {
  return isPdfPasswordProtected(error) ? t('general.error.pdfPasswordProtected') : fallback;
}

/** The refusal, as something the applicant can do something about. */
export function uploadFailureMessage(error: unknown, t: TextFn = defaultText): string {
  if (isPdfPasswordProtected(error)) return t('general.error.pdfPasswordProtected');
  const status = error instanceof VerificationApiError ? error.statusCode : null;
  const raw = error instanceof Error ? error.message.toLowerCase() : '';

  if (status === 413 || raw.includes('too large')) {
    return t('uploadDocument.upload.fileTooLarge', { hint: uploadHint(t) });
  }
  if (raw.includes('mimetype') || raw.includes('mime type') || raw.includes('unsupported')) {
    return t('uploadDocument.upload.fileType', { hint: uploadHint(t) });
  }
  // A 4xx we have no better words for still says the file is the problem, so
  // the person retries with a DIFFERENT one rather than the same one twice.
  if (status !== null && status >= 400 && status < 500) {
    return t('uploadDocument.upload.fileUnreadable', { hint: uploadHint(t) });
  }
  return t('uploadDocument.upload.failed');
}
