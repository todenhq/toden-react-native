import { ADDRESS_FIXED_TEXTS } from './address';
import { BUSINESS_FIXED_TEXTS } from './business';
import { CAPTURE_FIXED_TEXTS } from './capture';
import { FLOW_FIXED_TEXTS } from './flow';
import { LIVENESS_FIXED_TEXTS } from './liveness';
import { MESSAGES_FIXED_TEXTS } from './messages';

/** Every fixed text, by area. A key in two areas has one wording (fixedTexts.test.ts). */
export const FIXED_TEXT_GROUPS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  address: ADDRESS_FIXED_TEXTS,
  business: BUSINESS_FIXED_TEXTS,
  capture: CAPTURE_FIXED_TEXTS,
  flow: FLOW_FIXED_TEXTS,
  liveness: LIVENESS_FIXED_TEXTS,
  messages: MESSAGES_FIXED_TEXTS,
};

/** Key to its English wording, for every fixed text the screens read through t(). */
export const FIXED_TEXTS: Readonly<Record<string, string>> = {
  ...ADDRESS_FIXED_TEXTS,
  ...BUSINESS_FIXED_TEXTS,
  ...CAPTURE_FIXED_TEXTS,
  ...FLOW_FIXED_TEXTS,
  ...LIVENESS_FIXED_TEXTS,
  ...MESSAGES_FIXED_TEXTS,
};
