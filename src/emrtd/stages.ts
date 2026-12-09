// ---------------------------------------------------------------------------
// How far a chip read has got.
//
// iOS puts a system sheet over the whole read and narrates it. Android has NO
// system NFC UI at all, so the same read is otherwise a bare spinner: the user
// cannot tell whether the chip has even been detected, let alone that three
// data groups are being pulled off it — and the natural response to that
// silence is to lift the document, which aborts the read.
//
// The wording is deliberately identical to the iOS sheet's, so both platforms
// narrate the read the same way. Ported from the Flutter SDK's NfcReadStage —
// keep the two in step.
// ---------------------------------------------------------------------------

import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

export type NfcReadStage =
  /** Session open, waiting for the user to actually present the chip. */
  | 'waiting'
  /** Chip detected; opening the BAC session with the MRZ key. */
  | 'authenticating'
  /** Reading DG1 — the document's printed details. */
  | 'readingData'
  /** Reading EF.SOD — kilobytes, so the long one, and the step users abandon. */
  | 'readingSecurity'
  /** Reading DG2 — the chip's portrait. */
  | 'readingPhoto'
  /** Reading the optional detail groups (DG7/DG11/DG12) — small and quick. */
  | 'readingDetails'
  /** Everything that could be read has been. */
  | 'done';

/** Order of the read, used to decide which steps are already complete. */
export const NFC_STAGE_ORDER: NfcReadStage[] = [
  'waiting',
  'authenticating',
  'readingData',
  'readingSecurity',
  'readingPhoto',
  'readingDetails',
  'done',
];

/** Short label for the step list. */
export function nfcStageLabel(stage: NfcReadStage, t: TextFn = defaultText): string {
  switch (stage) {
    case 'waiting':
      return t('nfc.waiting');
    case 'authenticating':
      return t('nfc.stage.authenticating');
    case 'readingData':
      return t('nfc.stage.readingData');
    case 'readingSecurity':
      return t('nfc.stage.readingSecurity');
    case 'readingPhoto':
      return t('nfc.stage.readingPhoto');
    case 'readingDetails':
      return t('nfc.stage.readingDetails');
    case 'done':
      return t('nfc.stage.done');
  }
}

/**
 * One line on what the phone is actually doing.
 *
 * A chip read is invisible — no shutter, no preview — so the detail is what
 * stops a pause reading as a failure and prompting the user to lift the
 * document.
 */
export function nfcStageDetail(stage: NfcReadStage, t: TextFn = defaultText): string {
  switch (stage) {
    case 'waiting':
      return t('nfc.stageDetail.waiting');
    case 'authenticating':
      return t('nfc.stageDetail.authenticating');
    case 'readingData':
      return t('nfc.stageDetail.readingData');
    case 'readingSecurity':
      return t('nfc.stageDetail.readingSecurity');
    case 'readingPhoto':
      return t('nfc.stageDetail.readingPhoto');
    case 'readingDetails':
      return t('nfc.stageDetail.readingDetails');
    case 'done':
      return t('nfc.stageDetail.done');
  }
}

/** The document a chip read is of, as the iOS sheet names it. */
export type ChipDocument = 'passport' | 'card';

/**
 * The line shown on iOS's system NFC sheet while a stage runs.
 *
 * The sheet is iOS's own and COVERS the app during the read: its look is
 * fixed, so its words are the only narration an iOS user gets. Terse (the sheet
 * truncates), the long transfers say to keep holding, because lifting during
 * them is how the security file and the photo get lost, and each line carries
 * how far the read is, so a person holding still can see it move (redesign
 * 2026-12-02). A percentage rather than a bar of symbols: VoiceOver reads it
 * as words.
 */
export function nfcSheetMessage(stage: NfcReadStage, document: ChipDocument = 'passport', t: TextFn = defaultText): string {
  // A line break before the progress, in every language: each template keeps it.
  const percent = Math.round(nfcStageProgress(stage) * 100);
  switch (stage) {
    case 'waiting':
      return nfcSheetWaitingMessage(document, t);
    case 'authenticating':
      return t('nfc.sheet.authenticating', { percent });
    case 'readingData':
      return t('nfc.sheet.readingData', { percent });
    case 'readingSecurity':
      return t('nfc.sheet.readingSecurity', { percent });
    case 'readingPhoto':
      return t('nfc.sheet.readingPhoto', { percent });
    case 'readingDetails':
      return t('nfc.sheet.readingDetails', { percent });
    case 'done':
      return t('nfc.chipRead');
  }
}

/** The sheet's opening line: which document, and where the phone goes. */
export function nfcSheetWaitingMessage(document: ChipDocument = 'passport', t: TextFn = defaultText): string {
  return document === 'card' ? t('nfc.sheet.waitingCard') : t('nfc.sheet.waitingPassport');
}

/** The sheet's line when it opens again to finish a read that missed its security file. */
export const NFC_SHEET_FINISHING = 'Almost done. Keep your document against your phone to finish';

/** The sheet's closing line on a read that worked: the in-app tick's words. */
export const NFC_SHEET_DONE = 'Chip read';

/** NFC_SHEET_FINISHING in the flow's language. */
export function nfcSheetFinishing(t: TextFn = defaultText): string {
  return t('nfc.sheet.finishing');
}

/** NFC_SHEET_DONE in the flow's language. */
export function nfcSheetDone(t: TextFn = defaultText): string {
  return t('nfc.chipRead');
}

/** Position in the read, 0..1 — drives the progress bar. */
export function nfcStageProgress(stage: NfcReadStage): number {
  switch (stage) {
    case 'waiting':
      return 0;
    case 'authenticating':
      return 0.15;
    case 'readingData':
      return 0.35;
    case 'readingSecurity':
      return 0.6;
    case 'readingPhoto':
      return 0.85;
    case 'readingDetails':
      return 0.95;
    case 'done':
      return 1;
  }
}
