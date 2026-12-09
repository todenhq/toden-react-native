import type { DocumentHint } from './documentIdentity';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

// ---------------------------------------------------------------------------
// Capture hint copy.
//
// One instruction per rejection reason. Deliberately imperative and specific:
// a single message ("Align your ID within the frame") told the user nothing
// about WHICH way to move, and the commonest failure — holding the document
// too close — is the one people cannot guess, because the instinct on "it isn't
// reading" is to move nearer still.
//
// Copy is document-agnostic. `label` is the ID's own name so the same strings
// serve a passport, a card or a licence without special-casing any of them.
//
// Verbatim from the Flutter SDK's capture_hints.dart — keep the two identical.
// ---------------------------------------------------------------------------

export function documentHintText(hint: DocumentHint, label: string, t: TextFn = defaultText): string {
  switch (hint) {
    case 'searching':
      return t('uploadDocument.hint.searching', { document: label });
    case 'moreLight':
      return t('uploadDocument.hint.moreLight');
    case 'wrongDocument':
      // "your", not "a": an article chosen by letter misreads labels said as
      // letters or acronyms ("an SSNIT", "a NIN").
      return t('uploadDocument.hint.wrongDocument', { document: label });
    case 'showMrz':
      return t('uploadDocument.hint.showMrz');
    case 'moveCloser':
      return t('uploadDocument.hint.moveCloser');
    case 'moveBack':
      // The one users don't reach for on their own.
      return t('uploadDocument.hint.moveBack', { document: label });
    case 'centre':
      return t('uploadDocument.hint.centre', { document: label });
    // The four-corner gate. Fixed wording (no label) so all three SDKs say
    // exactly the same thing.
    case 'noDocument':
      return t('uploadDocument.hint.placeDocument');
    case 'cornerCutOff':
      return t('uploadDocument.hint.fitCorners');
    case 'tooClose':
      return t('uploadDocument.hint.spaceAround');
    case 'showBack':
      return t('uploadDocument.hint.showBack', { document: label });
    case 'holdStill':
      return t('uploadDocument.hint.holdStill');
    case 'captured':
      return t('uploadDocument.hint.captured');
    default:
      return t('uploadDocument.hint.searching', { document: label });
  }
}

/**
 * True when the hint is asking the user to change something, so the UI can
 * give it more weight than the neutral prompts.
 */
export function documentHintIsAction(hint: DocumentHint): boolean {
  return (
    hint === 'moreLight' ||
    hint === 'wrongDocument' ||
    hint === 'showMrz' ||
    hint === 'moveCloser' ||
    hint === 'moveBack' ||
    hint === 'centre' ||
    hint === 'noDocument' ||
    hint === 'cornerCutOff' ||
    hint === 'tooClose' ||
    hint === 'showBack'
  );
}
