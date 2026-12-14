import { DEFAULT_TEXTS } from './defaults';
import { BUSINESS_VARIANT_TEXTS } from './business-variants';
import { ADDRESS_BOOK_TEXTS } from './address-book';
import { STEP_TEXTS } from './step-texts';
import { FIXED_TEXTS } from './fixed';
import { CONTACT_DELIVERY_TEXTS } from './contact-delivery-texts';
import { CONTACT_WHATSAPP_TEXTS } from './contact-whatsapp-texts';

/**
 * Every text this SDK can show by key, with its English wording: the
 * customisable defaults plus the fixed texts. Where two lists hold the same key
 * the customisable default wins. The translation pipeline reads this map
 * (scripts/i18n/extract.mjs), and every per-language file is built from it.
 */
export const ENGLISH_TEXTS: Readonly<Record<string, string>> = {
  ...CONTACT_DELIVERY_TEXTS,
  ...CONTACT_WHATSAPP_TEXTS,
  ...FIXED_TEXTS,
  ...STEP_TEXTS,
  ...ADDRESS_BOOK_TEXTS,
  ...BUSINESS_VARIANT_TEXTS,
  ...DEFAULT_TEXTS,
};
