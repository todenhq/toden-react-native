// What the chip step says BEFORE the read starts: what is about to happen and
// how to hold the document. Most people have never had a phone read a passport
// and do not know the chip is in the cover, so the read waits for them to say
// they are ready. The same wording lives in the web SDK (lib/nfc-intro.ts) and
// Flutter (config/nfc_intro.dart); keep the three in step.

import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

export type NfcIntroPlatform = 'ios' | 'android' | 'other';

/** Passports keep the chip in a cover; cards keep it inside the card. */
export function isPassportId(idKey: string | null | undefined): boolean {
  return idKey != null && idKey.toLowerCase().includes('passport');
}

/** Which glyph a row shows; each SDK maps these to its own icon set. */
export type NfcIntroIcon = 'camera' | 'passport' | 'card' | 'phone' | 'hold';

export interface NfcIntroRow {
  icon: NfcIntroIcon;
  title: string;
  caption: string;
  /** Already done (the photo page, read during document capture): a check. */
  done?: boolean;
}

/**
 * The screen, in the shape of the address-monitoring explanation (the same
 * hero, grouped rows and highlighted "before you start" card).
 */
export interface NfcIntroCopy {
  title: string;
  description: string;
  rows: NfcIntroRow[];
  /** The highlighted card under the rows: a small lead, then the action. */
  before: { lead: string; tap: string };
}

/** Where the phone's reader is: the top edge on an iPhone, mid-back on Android. */
function restCaption(platform: NfcIntroPlatform, t: TextFn): string {
  if (platform === 'ios') return t('nfc.intro.rest.ios');
  if (platform === 'android') return t('nfc.intro.rest.android');
  return t('nfc.intro.rest.other');
}

/**
 * The intro for this document and phone. The photo page leads either way: done,
 * with a check, when document capture already read the code that unlocks the
 * chip (the usual case), or still to do when it did not (`needsCode`), so the
 * camera opening next is no surprise.
 */
export function nfcIntroCopy(
  {
    passport,
    platform,
    needsCode,
  }: {
    passport: boolean;
    platform: NfcIntroPlatform;
    needsCode: boolean;
  },
  t: TextFn = defaultText,
): NfcIntroCopy {
  const rows: NfcIntroRow[] = [
    needsCode
      ? { icon: 'camera', title: t('nfc.intro.scanPage.title'), caption: t('nfc.intro.scanPage.caption') }
      : { icon: 'camera', title: t('nfc.intro.pageScanned.title'), caption: t('nfc.intro.scanPage.caption'), done: true },
    passport
      ? { icon: 'passport', title: t('nfc.intro.closePassport.title'), caption: t('nfc.intro.closePassport.caption') }
      : { icon: 'card', title: t('nfc.intro.layCard.title'), caption: t('nfc.intro.layCard.caption') },
    {
      icon: 'phone',
      title: passport ? t('nfc.intro.place.passport') : t('nfc.intro.place.card'),
      caption: restCaption(platform, t),
    },
    {
      icon: 'hold',
      title: t('nfc.intro.hold.title'),
      caption: passport ? t('nfc.intro.hold.passport') : t('nfc.intro.hold.card'),
    },
  ];
  return {
    title: passport ? t('nfc.intro.title.passport') : t('nfc.intro.title.card'),
    description: passport ? t('nfc.intro.description.passport') : t('nfc.intro.description.card'),
    rows,
    before: { lead: t('nfc.intro.before.lead'), tap: t('nfc.intro.before.tap') },
  };
}
