import { myazaProviderName, needsProcessorDisclosure } from '../../lib/trust-attribution';
import { defaultText } from '../../i18n/translate';
import type { TextFn } from '../../i18n/types';

// ---------------------------------------------------------------------------
// The consent notice above Continue, as one paragraph of text and link parts.
// Mirrors the web SDK's ConsentLegalNotice.
//
// When the org's own logo replaces Myaza's in the footer, the paragraph opens
// by naming Myaza Trust as the provider for that organisation and calls the
// terms Myaza Trust's: Myaza still processes the applicant's data (and
// biometrics), so data protection law needs it disclosed. With the Myaza
// footer the notice is exactly what it always was. None of this wording is
// customisable. Pure, so the choice is unit-tested.
// ---------------------------------------------------------------------------

/** The two link labels' text keys (legal wording, never customisable). */
export const TERMS_LABEL_KEY = 'welcome.legal.termsLink';
export const PRIVACY_LABEL_KEY = 'welcome.legal.privacyLink';

/** The two link labels in English. */
export const TERMS_LABEL = defaultText(TERMS_LABEL_KEY);
export const PRIVACY_LABEL = defaultText(PRIVACY_LABEL_KEY);

export type LegalPart = { kind: 'text'; text: string } | { kind: 'terms' } | { kind: 'privacy' };

/** The sentence's text key: whose terms, and whether business data is named too. */
const SENTENCE = {
  myaza: { person: 'welcome.legal', business: 'welcome.legal.business' },
  custom: { person: 'welcome.legal.myaza', business: 'welcome.legal.myaza.business' },
};

export interface LegalNoticeInput {
  isBusiness: boolean;
  capturesFace: boolean;
  recordsVideo: boolean;
  /** `branding.trustAttribution` as the server sent it. */
  attribution: unknown;
  /** The workflow's `appearance.companyName`. */
  workflowCompanyName?: string;
  /** `branding.companyName`. */
  brandingCompanyName?: string;
}

export function consentLegalNotice(input: LegalNoticeInput, t: TextFn = defaultText): LegalPart[] {
  const namesMyaza = needsProcessorDisclosure(input.attribution);
  const org = namesMyaza
    ? myazaProviderName(input.attribution, input.workflowCompanyName, input.brandingCompanyName)
    : '';
  const lead = !namesMyaza
    ? ''
    : org
      ? `${t('welcome.legal.providedFor', { org })} `
      : `${t('welcome.legal.providedByMyaza')} `;
  const keys = SENTENCE[namesMyaza ? 'custom' : 'myaza'];
  // {terms} and {privacy} stay in the sentence: they become the two links.
  const main = t(input.isBusiness ? keys.business : keys.person);
  const extra = input.capturesFace
    ? ` ${t('welcome.legal.faceAndRecording')}`
    : input.recordsVideo
      ? ` ${t('welcome.legal.recording')}`
      : '';
  const sentence = lead + main + extra;
  return sentence
    .split(/(\{terms\}|\{privacy\})/)
    .filter((part) => part !== '')
    .map((part): LegalPart =>
      part === '{terms}' ? { kind: 'terms' } : part === '{privacy}' ? { kind: 'privacy' } : { kind: 'text', text: part },
    );
}

/** The paragraph as plain text, with the link labels in place (tests, a11y). */
export function legalNoticeText(parts: LegalPart[], t: TextFn = defaultText): string {
  return parts
    .map((p) => (p.kind === 'terms' ? t(TERMS_LABEL_KEY) : p.kind === 'privacy' ? t(PRIVACY_LABEL_KEY) : p.text))
    .join('');
}
