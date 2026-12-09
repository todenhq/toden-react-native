import { configScope, isFaceScope, isScopedBusiness } from '../../lib/scope';
import { businessKey } from '../../i18n/business-variants';
import type { VerificationConfig } from '../../types/config';
import type { IconName } from '../../components/Icon';
import { fillTokens } from '../../utils/tokens';
import { defaultText } from '../../i18n/translate';
import type { TextFn } from '../../i18n/types';
import {
  ADDRESS_PIN_BULLETS,
  BUSINESS_SCOPE_DESCRIPTION_KEYS,
  BUSINESS_SCOPE_TITLE_KEYS,
  CONTACT_BULLET_KEYS,
  DEFAULT_BUSINESS_DESCRIPTION,
  SCOPE_BULLETS,
  SCOPE_DESCRIPTIONS,
  SCOPE_TITLES,
  STEP_SECONDS,
  consentMinutes,
  consentTimeSentence,
  type Bullet,
} from './copy';
import { hasEmailVerificationStep, hasPhoneVerificationStep } from '../../config/contact';
import { bankAccountStepFor } from '../../config/bankAccount';
import { hasActiveQuestionnaire } from '../../config/questionnaire';
import { hasProofOfAddressStep } from '../../config/proofOfAddress';
import { mayAskSupportingDocuments } from '../../config/supportingDocuments';
import { hasAddressCollectionStep } from '../../config/addressCollection';
import {
  hasApplicantVerification,
  hasBusinessDocumentsStep,
  hasKeyPeopleCollection,
} from '../../config/businessSteps';

// ---------------------------------------------------------------------------
// What the consent screen SAYS, derived from what the flow actually DOES.
//
// Mirrors the web SDK's ConsentStep derivations exactly — a KYB flow gets the
// business title, description, step list and data clause, never the identity
// copy ("verify your government-issued ID" on a registry-lookup flow is simply
// false). The biometric sentence is derived, not assumed: claiming facial
// recognition on a flow with no face capture would be a false statement in a
// legal notice, and recording video without saying so is the failure that
// actually carries risk.
//
// Pure (no RN imports beyond types) so it is unit-testable next to the web
// SDK's consent-disclosure tests. The screen just renders this.
// ---------------------------------------------------------------------------

export interface ConsentProcessStep {
  icon: IconName;
  label: string;
  /** About how long the step takes a person, for the screen's time estimate. */
  seconds: number;
}

export interface ConsentModel {
  /** The KYB application flow, or a scoped business workflow: either way the
   *  legal notice names business data. */
  isBusiness: boolean;
  title: string;
  description: string;
  steps: ConsentProcessStep[];
  /** Drives the "facial recognition" sentence in the legal notice. */
  capturesFace: boolean;
  /** Drives the "recording this session" sentence. */
  recordsVideo: boolean;
}

/**
 * `t` resolves the customisable texts (a workflow's own words); the variant
 * titles and descriptions (business, a scope, a greeting by name) are not
 * customisable, as on web, but the older `consent.*` fields still win there.
 */
export function buildConsentModel(config: VerificationConfig, t: TextFn = defaultText): ConsentModel {
  // The scope is read FIRST, whoever the workflow is about: a scoped business
  // workflow runs its scope's own steps, never the KYB application.
  const scope = configScope(config);
  const isBusiness = !scope && config.subjectType === 'business';
  const scopedBusiness = isScopedBusiness(config);
  const bullet = (b: Bullet): ConsentProcessStep => ({
    icon: b.icon,
    label: t(businessKey(b.key, scopedBusiness)),
    seconds: STEP_SECONDS[b.key] ?? 30,
  });
  const faceScope = isFaceScope(scope);
  const firstName = config.userData?.firstName ?? '';

  const scopeTitle = SCOPE_TITLES[scope ?? ''];
  const variantTitle = firstName
    ? t('welcome.title.named', { firstName })
    : isBusiness
      ? t('welcome.title.business')
      : scopedBusiness
        ? t(BUSINESS_SCOPE_TITLE_KEYS[scope ?? ''] ?? '')
        : scopeTitle && t(scopeTitle);
  const title =
    variantTitle === undefined
      ? t('welcome.title', undefined, config.consent?.title)
      : config.consent?.title
        ? fillTokens(config.consent.title, config.userData)
        : variantTitle;
  const scopeDescription = SCOPE_DESCRIPTIONS[scope ?? ''];
  const variantDescription = isBusiness
    ? t(DEFAULT_BUSINESS_DESCRIPTION)
    : scopedBusiness
      ? t(BUSINESS_SCOPE_DESCRIPTION_KEYS[scope ?? ''] ?? '')
      : scopeDescription && t(scopeDescription);
  const calm =
    variantDescription === undefined
      ? t('welcome.description', undefined, config.consent?.description)
      : config.consent?.description
        ? fillTokens(config.consent.description, config.userData)
        : variantDescription;

  // A business flow captures a face only when the applicant verifies their own
  // identity in-flow; an individual flow whenever the selfie step is on.
  const capturesFace = isBusiness
    ? hasApplicantVerification(config.business)
    : faceScope || (!scope && config.enableSelfie !== false);
  const recordsVideo =
    capturesFace || (!isBusiness && !scope && config.enableDocumentCapture !== false);

  const steps: ConsentProcessStep[] = (
    (isBusiness
      ? [
          { icon: 'building-2', key: 'welcome.process.businessDetails' },
          { icon: 'badge-check', key: 'welcome.process.businessRegistry' },
        ]
      : scope
        ? scope === 'address'
          ? hasAddressCollectionStep(config.addressCollection)
            ? ADDRESS_PIN_BULLETS
            : []
          : SCOPE_BULLETS[scope] ?? []
        : []) as Bullet[]
  ).map(bullet); // a fresh array: the pushes below never touch the constants
  // On the CONTACT scope the catalogue bullet already says this — appending
  // the generic line showed "confirm your contact details" twice the moment
  // both channels were on.
  const hasEmail = hasEmailVerificationStep(config.emailVerification);
  const hasPhone = hasPhoneVerificationStep(config.phoneVerification);
  if (scope !== 'contact' && (hasEmail || hasPhone)) {
    const key = CONTACT_BULLET_KEYS[hasEmail && hasPhone ? 'both' : hasEmail ? 'email' : 'phone'];
    steps.push(bullet({ icon: 'lock', key }));
  }
  if (!isBusiness && !scope && config.enableDocumentCapture !== false) {
    steps.push(bullet({ icon: 'scan-line', key: 'welcome.process.captureDocument' }));
  }
  // The ID is checked once it is in hand: after the scan, before the selfie.
  if (!isBusiness && !scope) steps.push(bullet({ icon: 'badge-check', key: 'welcome.process.verifyId' }));
  // Chip-capable IDs additionally read the document's NFC chip — listed when
  // the flow enables NFC so the user knows to have the physical document to
  // hand (a non-chip ID simply skips the step). Individual flows only; a KYB
  // config can't carry `nfc`.
  if (!isBusiness && !scope && config.nfc?.enabled) {
    steps.push({ icon: 'nfc', label: t('welcome.process.nfcChip'), seconds: 30 });
  }
  if (!isBusiness && !scope && config.enableSelfie !== false) {
    steps.push(bullet({ icon: 'scan-face', key: 'welcome.process.selfie' }));
  }
  // Post-capture features, in the order the flow runs them. Each is gated on
  // the flow that actually asks for it, and skipped where a scope's own
  // catalogue bullet already covers the same step.
  // `mayAsk`, NOT the step-order predicate: that one resolves against the
  // verified IDs and consent runs before an ID is picked, so every scoped
  // document would answer "nothing to ask for" and go undisclosed.
  if (!isBusiness && mayAskSupportingDocuments(config.supportingDocuments)) {
    steps.push(bullet({ icon: 'file-text', key: 'welcome.process.supportingDocuments' }));
  }
  if (!isBusiness && hasProofOfAddressStep(config.proofOfAddress)) {
    steps.push(bullet({ icon: 'file-text', key: 'welcome.process.proofOfAddress' }));
  }
  if (scope !== 'address' && hasAddressCollectionStep(config.addressCollection)) {
    steps.push(bullet({ icon: 'map-pin-house', key: 'welcome.process.addressMap' }));
  }
  // Where the person (or the business) is paid: the bank account step (config/bankAccount.ts).
  if (bankAccountStepFor(config.bankAccount)) {
    steps.push(
      bullet({ icon: 'landmark', key: isBusiness ? 'welcome.process.bankAccount.business' : 'welcome.process.bankAccount' }),
    );
  }
  // The step-order predicate, not a raw fields check: a questionnaire with
  // questions but enabled: false never runs, so it must not be promised.
  if (scope !== 'questionnaire' && hasActiveQuestionnaire(config.questionnaire)) {
    steps.push(bullet({ icon: 'badge-check', key: 'welcome.process.questions' }));
  }
  if (isBusiness && hasKeyPeopleCollection(config.business)) {
    steps.push(bullet({ icon: 'users', key: 'welcome.process.keyPeople' }));
  }
  if (isBusiness && hasBusinessDocumentsStep(config.business)) {
    steps.push(bullet({ icon: 'file-text', key: 'welcome.process.businessDocuments' }));
  }
  if (isBusiness && hasApplicantVerification(config.business)) {
    steps.push(bullet({ icon: 'scan-face', key: 'welcome.process.applicant' }));
  }

  // The calm description, then how long the flow takes, a sentence of its own
  // (copy.ts consentTimeSentence): the face and contact screens already say.
  const timed = scope === 'contact' || faceScope ? null : consentTimeSentence(consentMinutes(steps), t);
  const description = timed ? `${calm} ${timed}` : calm;

  return { isBusiness: isBusiness || scopedBusiness, title, description, steps, capturesFace, recordsVideo };
}
