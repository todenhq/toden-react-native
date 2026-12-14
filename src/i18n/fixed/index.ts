import { ADDRESS_FIXED_TEXTS } from './address';
import { BIOMETRIC_CONSENT_FIXED_TEXTS } from './biometricConsent';
import { BUSINESS_FIXED_TEXTS } from './business';
import { CAPTURE_FIXED_TEXTS } from './capture';
import { CONTACT_CODE_SCREEN_FIXED_TEXTS } from './contactCodeScreen';
import { CONTACT_ENTRY_FIXED_TEXTS } from './contactEntry';
import { CONTACT_SEND_BY_FIXED_TEXTS } from './contactSendBy';
import { FLOW_FIXED_TEXTS } from './flow';
import { LIVENESS_FIXED_TEXTS } from './liveness';
import { MESSAGES_FIXED_TEXTS } from './messages';
import { TEST_CONTACTS_FIXED_TEXTS } from './testContacts';
import { TEST_RESULT_FIXED_TEXTS } from './testResult';
import { TEST_IDS_FIXED_TEXTS } from './testIds';
import { UPLOAD_ERROR_FIXED_TEXTS } from './uploadError';

/** Every fixed text, by area. A key in two areas has one wording (fixedTexts.test.ts). */
export const FIXED_TEXT_GROUPS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  address: ADDRESS_FIXED_TEXTS,
  biometricConsent: BIOMETRIC_CONSENT_FIXED_TEXTS,
  business: BUSINESS_FIXED_TEXTS,
  capture: CAPTURE_FIXED_TEXTS,
  contactCodeScreen: CONTACT_CODE_SCREEN_FIXED_TEXTS,
  contactEntry: CONTACT_ENTRY_FIXED_TEXTS,
  contactSendBy: CONTACT_SEND_BY_FIXED_TEXTS,
  flow: FLOW_FIXED_TEXTS,
  liveness: LIVENESS_FIXED_TEXTS,
  messages: MESSAGES_FIXED_TEXTS,
  testResult: TEST_RESULT_FIXED_TEXTS,
  testIds: TEST_IDS_FIXED_TEXTS,
  testContacts: TEST_CONTACTS_FIXED_TEXTS,
  uploadError: UPLOAD_ERROR_FIXED_TEXTS,
};

/** Key to its English wording, for every fixed text the screens read through t(). */
export const FIXED_TEXTS: Readonly<Record<string, string>> = {
  ...ADDRESS_FIXED_TEXTS,
  ...BIOMETRIC_CONSENT_FIXED_TEXTS,
  ...BUSINESS_FIXED_TEXTS,
  ...CAPTURE_FIXED_TEXTS,
  ...CONTACT_CODE_SCREEN_FIXED_TEXTS,
  ...CONTACT_ENTRY_FIXED_TEXTS,
  ...CONTACT_SEND_BY_FIXED_TEXTS,
  ...FLOW_FIXED_TEXTS,
  ...LIVENESS_FIXED_TEXTS,
  ...MESSAGES_FIXED_TEXTS,
  ...TEST_RESULT_FIXED_TEXTS,
  ...TEST_IDS_FIXED_TEXTS,
  ...TEST_CONTACTS_FIXED_TEXTS,
  ...UPLOAD_ERROR_FIXED_TEXTS,
};
