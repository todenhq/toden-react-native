// ---------------------------------------------------------------------------
// Pure derivations over the flow state.
//
// Split from verificationStore.ts (200-line rule). Everything here is a function of
// state alone — no `set`, no side effects — which is what makes the flow's
// shape (which steps run, in what order, against which country) testable and
// keeps a single answer to each of those questions.
// ---------------------------------------------------------------------------

import { configScope } from '../lib/scope';
import { hasSupportingDocumentsStep, verifiedIdsFor } from '../config/supportingDocuments';
import { bankAccountStepFor } from '../config/bankAccount';
import { requiresDocumentCapture, supportsNfcChip } from '../config/idTypes';
import {
  buildStepOrder,
  getStepProgress,
  nextStepInOrder,
  previousStepInOrder,
  type StepOrderOptions,
} from '../config/stepOrder';
import { hasProofOfAddressStep } from '../config/proofOfAddress';
import { addressFlowFor, hasAddressCollectionStep } from '../config/addressCollection';
import { webViewAvailable } from '../lib/webview-available';
import { addressVendorsStubbed } from '../lib/address-flow';
import { businessProductsForCountry, isBusinessFlow } from '../config/business';
import {
  hasApplicantVerification,
  hasBusinessDocumentsStep,
  hasKeyPeopleCollection,
} from '../config/businessSteps';
import { hasActiveQuestionnaire } from '../config/questionnaire';
import { hasConsentStep, openingStepOf } from '../config/consentStep';
import { applicantSelfCountry, keyPeoplePayload } from '../config/keyPeople';
import { businessDocumentsPayload } from '../config/businessDocumentGroups';
import { featuresFor } from './serverConfig';
import { countryOnIdStep } from '../lib/id-selection-layout';
import { offeredIdTypeRows } from '../lib/offered-id-types';
import { availableIdTypes } from '../lib/available-id-types';
import { poaCountryOf, poaOfferedCountries } from '../lib/poa-country-gate';
import { regionSubmission } from '../config/businessRegion';
import type { VerifyRequest } from '../services/api';
import type { VerificationStep, SupportedCountry } from '../types/config';
import type { VerificationState } from './state';

export function livenessEnabled(state: VerificationState): boolean {
  // Presence Intelligence off ⇒ no selfie step at all. This is the builder's
  // "Presence Intelligence step" switch (`enableSelfie`), and it outranks the
  // liveness-gesture question below: with no selfie there is nothing to run
  // gestures against. Checked first for that reason, and because omitting it
  // was why turning the step off in the workflow changed nothing here while it
  // worked on web.
  if (state.config.enableSelfie === false) return false;
  // Consumer baseline: liveness is on unless explicitly disabled.
  if (state.config.enableLiveness === false) return false;
  // The ID the capture leg ends on. A multi-ID flow clears the picked ID as
  // each one is committed, and the selfie follows the LAST one, so once every
  // ID is in it is that ID's switch. Reading only the picked ID put the selfie
  // back in the order after an ID the server had switched it off for, and Back
  // from the next step landed on a selfie that never ran.
  // While an ID reopened by Go back is retaken, the last ID is the last one
  // held behind it.
  const held = state.multiIdHeldSlots ?? [];
  const idType =
    held[held.length - 1]?.idType ??
    state.selectedIdType ??
    state.multiIdSlots[state.multiIdSlots.length - 1]?.idType;
  if (!idType) return true;
  // Server flag wins when present; otherwise keep the consumer baseline (on).
  const features = featuresFor(state.serverConfig, effectiveCountry(state), idType);
  return features ? features.livenessCheck : true;
}

/**
 * Derive the step-order inputs from live state.
 *
 * `hasDocCapture` defaults TRUE before an ID is picked so the order stays a
 * plausible shape while the user is still on consent — nothing navigates by it
 * until an ID is selected, and the same default is what the web SDK's progress
 * bar uses.
 */
export function stepOrderOptions(state: VerificationState): StepOrderOptions {
  const { config } = state;
  const idType = state.selectedIdType;
  return {
    isBusiness: isBusinessFlow(config),
    scope: configScope(config),
    business: config.business,
    hasDocCapture: idType ? requiresDocumentCapture(idType) : true,
    hasNfc: nfcEnabled(state),
    hasLiveness: livenessEnabled(state),
    // Individual flows offer the workflow's `countries`; the KYB applicant's
    // own capture leg has no such list (business configs carry no individual
    // fields), so it offers the org's GRANTED countries — the applicant may
    // hold an ID issued anywhere the org can verify. Mirrors the web SDK.
    // EXCEPT when the applicant picked THEMSELVES from the key people and
    // that entry carries a country: "where was your ID issued?" was already
    // answered there, so the leg skips the country-select step.
    // The combined layout (the default) picks the country on the ID-type step
    // instead (lib/id-selection-layout.ts), so there is no step of its own.
    hasCountrySelect:
      countrySelectOptions(state).length > 1 &&
      applicantSelfCountry(state.businessApplication) === null &&
      !countryOnIdStep(state.config),
    hasConsent: hasConsentStep(config),
    hasEmailVerification: config.emailVerification?.enabled === true,
    hasPhoneVerification: config.phoneVerification?.enabled === true,
    hasPoa: hasProofOfAddressStep(config.proofOfAddress),
    // Resolved against the ID actually picked — that is what decides whether
    // the step has anything to ask for.
    hasSupportingDocuments: hasSupportingDocumentsStep(
      config.supportingDocuments,
      verifiedIdsFor({
        country: state.selectedCountry ?? config.country,
        idType: state.selectedIdType,
        multiIdSlots: [...(state.multiIdSlots ?? []), ...(state.multiIdHeldSlots ?? [])],
      }),
    ),
    hasAddressCollection: hasAddressCollectionStep(config.addressCollection),
    // An absent search flag means no search SCREEN, never an error: the
    // applicant places the pin by hand, the fallback every address failure
    // degrades to.
    addressFlow: addressFlowFor(
      config,
      state.serverConfig.addressSearch === true,
      addressVendorsStubbed({ environment: state.serverConfig.environment }),
      Boolean(state.serverConfig.mapsFrameUrl) && webViewAvailable(),
    ),
    // A picked saved address replaces the capture steps (lib/address-book.ts).
    addressBookReused: state.addressBookReuse != null,
    hasQuestionnaire: hasActiveQuestionnaire(config.questionnaire),
    // The workflow's bank account step, in the ID's country.
    hasBankAccount: bankAccountStepFor(config.bankAccount) !== null,
    // Present only on a session a reviewer sent back. Narrows the order to the
    // steps they ticked, so somebody fixing one blurry photo is not walked
    // through the whole flow again.
    resubmit: config.resubmit,
  };
}

/**
 * The countries the country-select step offers: the workflow's `countries`
 * when configured, else the org's granted countries from the server config
 * (the KYB applicant leg's case — business configs carry no individual
 * country list). Empty while the server config is still loading.
 */
export function countrySelectOptions(state: Pick<VerificationState, 'config' | 'serverConfig'>): string[] {
  const configured = (state.config.countries ?? []).map((entry) => entry.country.toUpperCase());
  if (configured.length > 0) return configured;
  if (state.serverConfig.status !== 'ready') return [];
  const seen = new Set<string>();
  for (const row of offeredIdTypeRows(state.serverConfig.idTypes, state.config)) seen.add(row.country.toUpperCase());
  return [...seen];
}

/**
 * Whether the ID-type picker would list `idType` in `country`: the server's
 * rows, narrowed by the workflow's (or that country's pinned) `idTypes`
 * (lib/available-id-types.ts). The capture check's "Switch to {country}" and
 * the country hint that keeps the photos both ask this, so neither can land
 * the applicant on an ID the picker does not offer.
 */
export function idTypeOfferedIn(
  state: Pick<VerificationState, 'config' | 'serverConfig'>,
  country: string,
  idType: string,
): boolean {
  return availableIdTypes(country, state.config, state.serverConfig).some((t) => t.key === idType);
}

/**
 * Whether the ID-type step carries the country row: the combined layout on a
 * flow that offers more than one country, unless a KYB applicant already
 * named theirs, or a multi-ID run is past its first check (the country is
 * settled for the run by then). Mirrors the web SDK's IdTypeStep `countryHere`.
 */
export function idCountryOnStep(
  state: Pick<VerificationState, 'config' | 'serverConfig' | 'businessApplication' | 'multiIdSlotIndex'>,
): boolean {
  return (
    countryOnIdStep(state.config) &&
    countrySelectOptions(state).length > 1 &&
    applicantSelfCountry(state.businessApplication) === null &&
    state.multiIdSlotIndex <= 0
  );
}

/**
 * Where the applicant picks the ID's country again: the country step, or on
 * the combined layout the ID-type step that carries the country row. Null when
 * the flow has no picker to go back to: a single country (a workflow that
 * locks it included), a KYB applicant who already named theirs, a multi-ID run
 * past its first check, or a resubmission that leaves the step out. The
 * capture check's "Choose another country" is offered only when this is not null.
 */
export function countryPickerStep(state: VerificationState): VerificationStep | null {
  if (state.multiIdSlotIndex > 0) return null;
  const order = buildStepOrder(stepOrderOptions(state));
  if (order.includes('country-select')) return 'country-select';
  if (idCountryOnStep(state) && order.includes('id-type')) return 'id-type';
  return null;
}

/**
 * The Proof of Address step's country (lib/poa-country-gate.ts): on the
 * address scope the declared country, elsewhere the one picked on the step,
 * else the ID's when the org accepts it. Null holds Continue.
 */
export function poaCountryFor(
  state: Pick<VerificationState, 'config' | 'selectedCountry' | 'poaCountry'>,
): string | null {
  return poaCountryOf({
    scope: configScope(state.config),
    selectedCountry: state.selectedCountry,
    poaCountry: state.poaCountry,
    idCountry: state.selectedCountry ?? state.config.country ?? null,
    offered: poaOfferedCountries(state.config.proofOfAddress?.countries),
  });
}

/**
 * The country this session is actually verifying against.
 *
 * A multi-region flow lets the user pick one, and that choice — not the
 * workflow's primary country — decides the ID types, the validators, the
 * endpoints and the chip capability. Every read must go through here; a stray
 * `config.country` in a later step is a flow that offers Ghanaian IDs and then
 * validates them as Nigerian.
 *
 * KYB configs carry no individual `country`, so the applicant's capture leg
 * falls back to the registry country until (or unless) a country is picked.
 */
export function effectiveCountry(state: VerificationState): SupportedCountry {
  return (state.selectedCountry ??
    state.config.country ??
    state.business.country ??
    state.config.business?.country) as SupportedCountry;
}

/**
 * The registry details a KYB submission carries.
 *
 * The country is the one PICKED on business-details (multi-registry workflows
 * offer several) rather than the workflow's primary, and the product is
 * narrowed to that country — offering Nigeria's TIN after the visitor picks
 * Ghana produces a submission the server refuses.
 */
export function businessSubmission(state: VerificationState): {
  country: string;
  product: string;
  payload: NonNullable<VerifyRequest['business']>;
} {
  const config = state.config.business!;
  const b = state.business;
  const app = state.businessApplication;
  const people = keyPeoplePayload(app.keyPeople, app.applicantKeyPersonIndex);
  const country = b.country ?? config.country;
  const product = b.product ?? businessProductsForCountry(config, country)[0]!;
  const text = (value: string): string | undefined => {
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  };
  return {
    country,
    product,
    payload: {
      registrationNumber: b.registrationNumber.trim(),
      product,
      ...(text(b.registrationName) ? { registrationName: text(b.registrationName) } : {}),
      // The state or region it is registered in, or that it is not listed
      // (config/businessRegion.ts): one of the two, neither without regions.
      ...regionSubmission(b),
      ...(text(b.contactEmail) ? { contactEmail: text(b.contactEmail) } : {}),
      ...(text(b.address) ? { address: text(b.address) } : {}),
      ...(text(b.email) ? { email: text(b.email) } : {}),
      ...(text(b.phone) ? { phone: text(b.phone) } : {}),
      ...(text(b.website) ? { website: text(b.website) } : {}),
      // The five registry facts, sent only when filled. The server drops any
      // the workflow has switched off, so an over-send is validate-and-drop
      // rather than an error, and an under-send is what the required-field
      // 422 is for.
      ...(text(b.dateOfIncorporation) ? { dateOfIncorporation: text(b.dateOfIncorporation) } : {}),
      ...(text(b.taxId) ? { taxId: text(b.taxId) } : {}),
      ...(text(b.vatNumber) ? { vatNumber: text(b.vatNumber) } : {}),
      ...(text(b.companyType) ? { companyType: text(b.companyType) } : {}),
      ...(text(b.natureOfBusiness) ? { natureOfBusiness: text(b.natureOfBusiness) } : {}),
      // Extras ride along ONLY when the workflow configures them — the server
      // ignores an unconfigured block, but sending one is a claim we did not
      // collect properly.
      ...(hasBusinessDocumentsStep(config) && app.documents.length > 0
        ? { documents: businessDocumentsPayload(app.documents) }
        : {}),
      ...(hasKeyPeopleCollection(config) && people.length > 0 ? { keyPeople: people } : {}),
      // The FATF fallback, attested: no natural person qualifies as a UBO.
      ...(app.uboUnidentifiable ? { uboUnidentifiable: true } : {}),
      ...(hasApplicantVerification(config) && app.applicantRole
        ? {
            applicant: {
              role: app.applicantRole,
              ...(app.applicantName.trim() ? { name: app.applicantName.trim() } : {}),
            },
          }
        : {}),
    },
  };
}

/**
 * Whether the chip-read step runs for the selected ID.
 *
 * Off unless the workflow turns it on — a chip read needs a physical document
 * with a chip AND an NFC radio, so it is never a silent default. `idTypes` is
 * a list of "CC/idType" keys; absent/empty means every chip-capable ID.
 */
export function nfcEnabled(state: VerificationState): boolean {
  return nfcDecision(state).enabled;
}

/**
 * Whether the chip step runs — and, when it does not, WHICH condition removed it.
 *
 * Four independent gates can each delete this step, and a missing step looks
 * identical from the outside however it went missing: the flow simply walks past
 * the chip read with nothing logged. That has already cost real debugging time
 * once, when a transient native-module miss was indistinguishable from a phone
 * with no NFC radio.
 *
 * The reason is therefore returned rather than collapsed into a boolean, and
 * logged in dev. It costs nothing in production and turns "the NFC screen did
 * not show up" into a one-line answer.
 */
export function nfcDecision(state: VerificationState): { enabled: boolean; reason?: string } {
  const nfc = state.config.nfc;
  if (nfc?.enabled !== true) return { enabled: false, reason: 'workflow_nfc_disabled' };
  const idType = state.selectedIdType;
  if (!idType) return { enabled: false, reason: 'no_id_type_selected' };
  // The server's per-row answer wins when config has loaded — it covers
  // documents the local catalogue has never heard of.
  const country = effectiveCountry(state);
  const row = state.serverConfig.idTypes.find(
    (t) => t.country === country && t.idType === idType,
  );
  if (!supportsNfcChip(country, idType, row?.supportsNfc)) {
    return { enabled: false, reason: `id_not_chip_capable:${country}/${idType}` };
  }
  const keys = nfc.idTypes;
  if (!keys || keys.length === 0) return { enabled: true };
  return keys.includes(`${country}/${idType}`)
    ? { enabled: true }
    : { enabled: false, reason: `id_not_selected_in_workflow:${country}/${idType}` };
}

/** The step that follows `step`, given the current selection + flags. */
export function nextStepAfter(step: VerificationStep, state: VerificationState): VerificationStep {
  return nextStepInOrder(step, stepOrderOptions(state));
}

/** The step before `step` (for the back button). */
export function previousStepBefore(step: VerificationStep, state: VerificationState): VerificationStep {
  return previousStepInOrder(step, stepOrderOptions(state));
}

/**
 * The step this flow OPENS on: 'consent', or the first real step when the
 * workflow switched the consent screen off (`consentStep: false`). The store
 * starts and resets here, the progress watcher judges "untouched" against it,
 * and the flow hides Back on it. Never depends on anything the applicant has
 * yet to choose: only later steps do.
 */
export function openingStep(state: VerificationState): VerificationStep {
  return openingStepOf(buildStepOrder(stepOrderOptions(state)));
}

/** Percentage complete, for the sheet's progress indicator. */
export function stepProgress(step: VerificationStep, state: VerificationState): number {
  return getStepProgress(step, stepOrderOptions(state));
}
