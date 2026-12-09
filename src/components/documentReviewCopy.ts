// ─── The review screen's words, per capture mode ──────────────────────────────
//
// The document review is shared by both ways a document gets in. "Retake" and
// "captured" describe a camera, which an upload-only workflow
// (`allowDocumentScan: false`) never shows the applicant, so that mode says
// "Replace" and "added" instead, matching the web SDK. Scan mode (scan-only and
// both-on) keeps its words exactly.
//
// Pure, so the wording is pinned by a test without mounting React Native.

import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';
import { inSentence } from './readyPrimerContent';

export type DocumentCaptureMode = 'scan' | 'upload';

export interface DocumentReviewCopy {
  /** Upload mode: the action replaces the photo rather than retaking it. */
  replaces: boolean;
  /** The line above the thumbnails saying the capture is complete. */
  status: string;
  /** The labelled action under each thumbnail. */
  redo: string;
  /** The screen reader label for that action, naming the side ('front' or 'back'). */
  redoAccessibility: (side: string) => string;
  /** The enlarged view's button, naming the side ('front' or 'back'). */
  redoSide: (side: string) => string;
}

/** The side a caller named: its id ('back') or its English label ('Back'). */
const isBack = (side: string): boolean => side.toLowerCase() === 'back';

export function documentReviewCopy(
  mode: DocumentCaptureMode,
  twoSided: boolean,
  t: TextFn = defaultText,
): DocumentReviewCopy {
  if (mode === 'upload') {
    return {
      replaces: true,
      status: twoSided ? t('uploadDocument.review.bothAdded') : t('uploadDocument.review.photoAdded'),
      redo: t('uploadDocument.replace'),
      redoAccessibility: (side) =>
        isBack(side) ? t('uploadDocument.replaceBackPhoto') : t('uploadDocument.replaceFrontPhoto'),
      redoSide: (side) => (isBack(side) ? t('uploadDocument.replaceBack') : t('uploadDocument.replaceFront')),
    };
  }
  const retake = (side: string) => (isBack(side) ? t('uploadDocument.retakeBack') : t('uploadDocument.retakeFront'));
  return {
    replaces: false,
    status: twoSided ? t('uploadDocument.review.bothCaptured') : t('uploadDocument.review.photoCaptured'),
    redo: t('common.retake'),
    redoAccessibility: retake,
    redoSide: retake,
  };
}

/** The loading screen while a scan moves straight on. A loading state, so fixed
 *  wording, outside the customisable texts (read through t() on screen). */
export function documentHandoverCopy(
  t: TextFn = defaultText,
  /** The chosen ID's short name ("Passport"): "Checking your passport". */
  document = t('idType.name.document'),
): { title: string; description: string } {
  return {
    title: t('uploadDocument.handover.title', { document: inSentence(document) }),
    description: t('uploadDocument.handover.description'),
  };
}

/** The handover's English (documentHandoverCopy). */
export const DOCUMENT_HANDOVER_COPY = documentHandoverCopy();

/** A name as English writes it mid-sentence: lower case, abbreviations kept ("NIN slip"). Other languages keep it as written. */
function midSentence(name: string, language: string): string {
  if (language !== 'en') return name;
  return name
    .trim()
    .split(' ')
    .map((word) => (word.length > 1 && word === word.toUpperCase() ? word : word.toLowerCase()))
    .join(' ');
}

/**
 * What tapping a document's card does, said with its name for a screen reader
 * (components/DocumentTile): "View the bank statement larger". A side of the
 * ID has its own sentence ("View the front larger"), so each language can
 * name the side its own way.
 */
export function viewLargerLabel(
  name: string,
  t: TextFn = defaultText,
  language = 'en',
  side?: 'front' | 'back',
): string {
  if (side === 'front') return t('uploadDocument.viewer.viewFront');
  if (side === 'back') return t('uploadDocument.viewer.viewBack');
  return t('uploadDocument.viewer.viewLarger', { item: midSentence(name, language) });
}
