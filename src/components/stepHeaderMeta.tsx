import { isBusinessFlow } from '../config/business';
import { ID_TYPES, documentName, getScanSides, shortDocumentLabel } from '../config/idTypes';
import { poaDocumentTypes, poaMaxAgeDays, poaNamePolicy } from '../config/proofOfAddress';
import { poaKindDays } from '../lib/poa-subtypes';
import { documentCaptureMethods } from '../config/documentCaptureMethods';
import { contactCodeLength, contactMeta, type ContactChallenge } from '../config/contact';
import { isScopedBusiness } from '../lib/scope';
import { whatsappOffered } from '../config/whatsapp-optin';
import { addressBookMeta, addressStepMeta } from '../screens/address';
import { resolveSupportingDocuments, verifiedIdsFor } from '../config/supportingDocuments';
import {
  applicantRoleMeta,
  businessDetailsMeta,
  businessDocumentsMeta,
  businessKeyPeopleMeta,
  countrySelectMeta,
  documentCaptureMeta,
  nfcMeta,
  proofOfAddressMeta,
  questionnaireMeta,
  supportingDocumentsMeta,
} from './stepHeaderCopy';
import type { TextFn } from '../i18n/types';
import type { DocumentCapturePhase } from '../store/state';
import type { VerificationStep, ResolvedVerificationConfig, SupportedCountry } from '../types/config';

// ---------------------------------------------------------------------------
// The sheet header's title and description, per step.
//
// Split from VerificationFlow.tsx (200-line rule). Each step owns its own copy — the
// screens export their `…Meta` — and this only chooses between them, so adding
// a step means adding its meta beside the screen, not editing a shell.
// ---------------------------------------------------------------------------

function labelFor(country: SupportedCountry, idType: string | null, t: TextFn): string {
  const label = idType ? Object.values(ID_TYPES).flat().find((def) => def.key === idType)?.label : undefined;
  return label ? documentName(label, t) : t('idType.name.document');
}

export interface StepHeaderContext {
  config: ResolvedVerificationConfig;
  country: SupportedCountry;
  selectedIdType: string | null;
  documentCapturePhase: DocumentCapturePhase;
  /** The liveness step is on its hand-over loading screen: no header, as the submitted step. */
  selfieHandingOver?: boolean;
  /** Outstanding contact code — lets the header describe the OTP in flight. */
  contactChallenge: ContactChallenge | null;
  /**
   * The presence primer is on screen in place of the address step's body.
   *
   * It carries its own title, so the step's would sit above it saying something
   * else about a screen that is not showing. Blanking the header leaves just
   * the back arrow, the way the consent step does.
   */
  addressIntroPending?: boolean;
  /** The entrance step is framing street imagery rather than asking for a photo. */
  addressEntranceFraming?: boolean;
  /** The proof-of-address kind the applicant has picked, so the header can ask
   *  for what the workflow's name rule wants on THAT document. */
  poaDocumentType?: string | null;
  /** Where the proof of address is from (store/derive.ts poaCountryFor): its
   *  kinds and name rule follow that country, not the ID's. */
  poaCountry?: string | null;
  /** The ID-type step carries the country row (store/derive.ts idCountryOnStep). */
  idCountryOnStep?: boolean;
  /** The committed multi-ID slots, so the supporting-documents header resolves
   *  the SAME list the screen shows. */
  multiIdSlots?: Array<{ idType: string }>;
  /** The address book step's phase and the email a code went to. */
  /** The workflow's texts (useText): every fixed header is customisable. */
  t: TextFn;
}

export function stepHeaderMeta(
  currentStep: VerificationStep,
  {
    config,
    country,
    selectedIdType,
    documentCapturePhase,
    selfieHandingOver = false,
    contactChallenge,
    addressIntroPending,
    addressEntranceFraming,
    poaDocumentType,
    poaCountry,
    idCountryOnStep,
    multiIdSlots,
    t,
  }: StepHeaderContext,
): { title: string; description: string | null } {
  const label = labelFor(country, selectedIdType, t);
  // A scoped business workflow words its screens for the company.
  const scopedBusiness = isScopedBusiness(config);
  if (addressIntroPending) return { title: '', description: null };
    switch (currentStep) {
      case 'consent':
        return { title: '', description: null as string | null };
      case 'id-type':
        // The combined layout picks the country here too, and says so.
        return idCountryOnStep
          ? { title: t('selectDocument.combined.title'), description: t('selectDocument.combined.description') }
          : { title: t('selectDocument.idType.title'), description: t('selectDocument.idType.description') };
      case 'id-input':
        // The number is all this step asks for. The name comes from the
        // integrator (mount props / the session), never the applicant.
        return { title: t('selectDocument.idInput.title', { idLabel: label }), description: t('selectDocument.idInput.description') };
      case 'document-capture':
        if (documentCapturePhase === 'checking') return { title: '', description: null };
        // Phase-aware title/description live in the header (synced from the
        // capture screen via `documentCapturePhase`) — mirrors Flutter.
        // The step calls it by its short name: "Passport", not
        // "International Passport" (the step's pill and hints say the same).
        return documentCaptureMeta(
          documentCapturePhase,
          shortDocumentLabel(selectedIdType, label, t),
          documentCaptureMethods(config).scan ? 'scan' : 'upload',
          t,
          selectedIdType ? getScanSides(selectedIdType) === 'front_and_back' : false,
        );
      case 'liveness':
        // The hand-over's loading screen carries its own title, as the
        // submitted step's does, so the two match and nothing jumps.
        if (selfieHandingOver) return { title: '', description: null };
        return { title: t('presence.title'), description: t('presence.camera.description') };
      case 'questionnaire':
        return questionnaireMeta(config.questionnaire?.title, config.questionnaire?.description, t, scopedBusiness);
      case 'bank-account':
        return isBusinessFlow(config)
          ? { title: t('bankAccount.title.business'), description: t('bankAccount.description.business') }
          : { title: t('bankAccount.title'), description: t('bankAccount.description') };
      case 'email-verification':
        // The step's own content carries the line under its title (the entry and code screens), so
        // the header has the title alone and never says it twice.
        return {
          ...contactMeta('email', {
            codeLength: contactCodeLength(config.emailVerification),
            challenge: contactChallenge,
            alphanumeric: config.emailVerification?.alphanumericCode === true,
          }, t, scopedBusiness),
          description: null,
        };
      case 'phone-verification':
        return {
          ...contactMeta('phone', {
            codeLength: contactCodeLength(config.phoneVerification),
            challenge: contactChallenge,
            alphanumeric: config.phoneVerification?.alphanumericCode === true,
            whatsappOffered: whatsappOffered(config.phoneVerification, contactChallenge?.country),
          }, t, scopedBusiness),
          description: null,
        };
      case 'proof-of-address': {
        // Word the ask by the rule the server will judge THIS document under:
        // the picked kind, else the first the country offers (what the screen
        // preselects). Under `off` the header stops asking for the name.
        // Both follow the document's own country, which need not be the ID's.
        // The window is the picked kind's (0, any date, states the default).
        const poa = config.proofOfAddress;
        const kinds = poaDocumentTypes(poa, poaCountry);
        const kind = poaDocumentType && (kinds as string[]).includes(poaDocumentType)
          ? (poaDocumentType as (typeof kinds)[number])
          : kinds[0]!;
        return proofOfAddressMeta(
          poaKindDays(poa, kind) || poaMaxAgeDays(poa),
          poaNamePolicy(poa, poaCountry, kind) !== 'off',
          t,
          scopedBusiness,
        );
      }
      case 'address-book':
        return addressBookMeta(t);
      case 'address-search':
      case 'address-collection':
      case 'address-entrance':
      case 'address-review':
        return addressStepMeta(currentStep, config.subjectType === 'business', { framing: addressEntranceFraming }, t);
      case 'country-select':
        return countrySelectMeta(t);
      case 'business-details':
        return businessDetailsMeta(t);
      case 'business-key-people':
        return businessKeyPeopleMeta(t);
      case 'business-documents':
        return businessDocumentsMeta(t);
      case 'supporting-documents':
        // Resolved exactly as the screen resolves its own slots, or the header
        // could name a number the body does not show.
        return supportingDocumentsMeta(
          resolveSupportingDocuments(
            config.supportingDocuments,
            verifiedIdsFor({ country, idType: selectedIdType, multiIdSlots }),
          ),
          t,
        );
      case 'applicant-role':
        return applicantRoleMeta(t);
      case 'nfc':
        return nfcMeta(t, shortDocumentLabel(selectedIdType, label, t));
      case 'submitted':
      default:
        return { title: '', description: null };
    }
}
