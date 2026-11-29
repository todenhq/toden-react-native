// ---------------------------------------------------------------------------
// Business (KYB) APPLICATION step gates.
//
// Which steps a KYB workflow adds beyond the registration details: key-people
// collection, supporting documents, and applicant identity verification. Single
// source of truth for what is in the flow and in what order — the step order,
// the progress bar, and each step's navigation all read these.
//
// Mirrors the web SDK's `lib/business-application.ts` (the sequencing half; the
// row-validation/payload half lands with the KYB step itself).
// ---------------------------------------------------------------------------

import type { BusinessDocumentKey, WorkflowBusinessConfig } from '../types/business';
import type { VerificationStep } from '../types/config';

/** Default display labels per document key (server contract). */
export const BUSINESS_DOCUMENT_LABELS: Record<BusinessDocumentKey, string> = {
  incorporation_certificate: 'Certificate of incorporation',
  memart: 'Memorandum and articles / company constitution',
  proof_of_address: 'Proof of business address',
  tax_document: 'Tax registration or clearance certificate',
  regulatory_license: 'Regulatory licence or permit',
  board_resolution: 'Board resolution',
  other: 'Other document',
  business_registration: 'Business registration certificate',
  good_standing_certificate: 'Certificate of good standing',
  registry_extract: 'Official company extract or profile from the registrar',
  annual_return: 'Latest annual return',
  register_of_directors: 'Register of directors',
  shareholder_register: 'Register of shareholders',
  share_certificate: 'Share certificate',
  ubo_declaration: 'Beneficial ownership declaration',
  power_of_attorney: 'Power of attorney',
  authorization_letter: 'Letter of authorisation',
  financial_statements: 'Financial statements or audited accounts',
};

/** Whether the flow collects key people from the applicant. */
export function hasKeyPeopleCollection(business: WorkflowBusinessConfig | undefined): boolean {
  return business?.keyPeople?.enabled === true && business.keyPeople.collect === true;
}

/** Whether the flow collects supporting business documents. */
export function hasBusinessDocumentsStep(business: WorkflowBusinessConfig | undefined): boolean {
  return business?.documents?.enabled === true;
}

/** Whether the applicant verifies their own identity in-flow. */
export function hasApplicantVerification(business: WorkflowBusinessConfig | undefined): boolean {
  return business?.applicant?.verification === true;
}

export interface ResolvedBusinessDocumentType {
  key: BusinessDocumentKey;
  label: string;
  required: boolean;
  /** How recent it must be, in months; null = any date. */
  maxAgeMonths: number | null;
}

/**
 * The document slots the flow renders. Enabled with absent/empty `types`
 * defaults to just a required incorporation certificate (server contract).
 */
export function resolveBusinessDocumentTypes(
  business: WorkflowBusinessConfig | undefined,
): ResolvedBusinessDocumentType[] {
  if (!hasBusinessDocumentsStep(business)) return [];
  const types = business?.documents?.types;
  if (!types || types.length === 0) {
    return [
      {
        key: 'incorporation_certificate',
        label: BUSINESS_DOCUMENT_LABELS.incorporation_certificate,
        required: true,
        maxAgeMonths: null,
      },
    ];
  }
  return types.map((t) => ({
    key: t.key,
    label: t.label ?? BUSINESS_DOCUMENT_LABELS[t.key] ?? t.key,
    required: t.required === true,
    maxAgeMonths: typeof t.maxAgeMonths === 'number' ? t.maxAgeMonths : null,
  }));
}

/** Minimum applicant-listed people the workflow demands (0 = skippable). */
export function keyPeopleMinEntries(business: WorkflowBusinessConfig | undefined): number {
  const kp = business?.keyPeople;
  if (!kp?.enabled || !kp.collect) return 0;
  return kp.minEntries ?? 0;
}

export type BusinessSectionStep =
  | 'business-details'
  | 'business-key-people'
  | 'business-documents'
  | 'applicant-role';

/** The ordered business-application steps this workflow configures. */
export function businessSectionSteps(
  business: WorkflowBusinessConfig | undefined,
  withQuestionnaire = false,
  withAddressCollection = false,
  withBankAccount = false,
): (BusinessSectionStep | 'questionnaire' | 'address-collection' | 'bank-account')[] {
  const steps: (BusinessSectionStep | 'questionnaire' | 'address-collection' | 'bank-account')[] = [
    'business-details',
  ];
  // The premises pin follows the company details it is about — before the
  // paperwork, and long before the application hands over to other people.
  if (withAddressCollection) steps.push('address-collection');
  // Documents BEFORE key people: they are about the company the applicant has
  // just identified, so they follow that thread, and the register's officer
  // list - which the key-people step is a confirmation of - is what should
  // still be in mind when they get to naming people.
  if (hasBusinessDocumentsStep(business)) steps.push('business-documents');
  // The company's bank account, checked against its registered name: company
  // details, so it stays in the company section, after the paperwork.
  if (withBankAccount) steps.push('bank-account');
  // The questionnaire BEFORE key people: its questions are about the COMPANY
  // (volumes, source of funds), so they belong with the company section — and
  // naming the directors leads into their verification, which is where the
  // application hands over to other people and stops being the applicant's
  // own form to finish. Mirrors the web SDK.
  if (withQuestionnaire) steps.push('questionnaire');
  if (hasKeyPeopleCollection(business)) steps.push('business-key-people');
  if (hasApplicantVerification(business)) steps.push('applicant-role');
  return steps;
}

/** Type guard so the step order can be walked without casting. */
export function isBusinessSectionStep(step: VerificationStep): step is BusinessSectionStep {
  return (
    step === 'business-details' ||
    step === 'business-key-people' ||
    step === 'business-documents' ||
    step === 'applicant-role'
  );
}
