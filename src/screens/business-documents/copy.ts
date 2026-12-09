import { defaultText } from '../../i18n/translate';
import type { TextFn } from '../../i18n/types';

// The business-documents step's own wording: the web SDK's business.documents.*
// keys, read through t() so they are translated. Not customisable texts: the
// shared contract (customisable_texts_vectors.json) does not name these keys,
// so they are fixed texts (i18n/fixed/business.ts), not DEFAULT_TEXTS.

/** The step's words in the flow's language (English without a `t`). */
export function businessDocumentsCopy(t: TextFn = defaultText) {
  return {
    required: t('business.documents.status.required'),
    optional: t('business.documents.status.optional'),
    next: t('business.documents.status.next'),
    accepts: t('business.documents.accepts'),
    acceptsOne: t('business.documents.acceptsOne'),
    validity: (months: number): string => t('business.documents.validity', { months }),
    progress: (current: number, total: number): string => t('business.documents.progress', { current, total }),
    /** Announced when a group opens: its place, then its title. */
    opened: (current: number, total: number, title: string): string =>
      t('business.documents.opened', { current, total, title }),
    uploaded: t('business.documents.uploaded'),
    uploading: t('business.documents.uploading'),
    replace: t('business.documents.replace'),
    remove: t('business.documents.remove'),
    /** An earlier group left without a document. */
    skipped: t('business.documents.skipped'),
    /** Reopen an earlier group. */
    change: t('business.documents.change'),
    /** The button on every group but the last. */
    nextButton: t('business.documents.next'),
    skip: t('business.documents.skip'),
    /** The upload area's title on a phone. */
    tapToChoose: t('business.documents.drop.tap'),
    errorUpload: t('business.documents.errorUpload'),
    /** Read out with the controls, naming the group they act on. */
    replaceLabel: (title: string): string => t('business.documents.replaceLabel', { title }),
    removeLabel: (title: string): string => t('business.documents.removeLabel', { title }),
    uploadingLabel: (title: string): string => t('business.documents.uploadingLabel', { title }),
    chooseLabel: (title: string): string => t('business.documents.chooseLabel', { title }),
    /** A tucked group card: the previous one (pressable) and the next one. */
    previousLabel: (title: string, detail: string): string =>
      t('business.documents.previousGroupLabel', { title, detail }),
    nextLabel: (title: string, detail: string): string => t('business.documents.nextGroupLabel', { title, detail }),
  };
}

/** The step's words in English, for callers outside a screen. */
export const BUSINESS_DOCUMENTS_COPY = businessDocumentsCopy();
