// ---------------------------------------------------------------------------
// Business (KYB) product catalogue + flow helpers.
//
// Mirrors the server's `business-products.ts` for DISPLAY only — labels and
// input hints. The server stays the source of truth: an unknown or unoffered
// product is rejected at POST /verify with `product_unsupported`, so nothing
// here needs to be authoritative, only honest about what to type.
// ---------------------------------------------------------------------------

import { COMPANY_INFO_FIELDS } from '../types/business';
import { configScope, type WorkflowScope } from '../lib/scope';
import type {
  CompanyInfoField,
  CompanyInfoMode,
  KeyPersonRole,
  SubjectType,
  WorkflowBusinessConfig,
} from '../types/business';
import { regionCountryName } from './regions';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

export interface BusinessProductDef {
  key: string;
  label: string;
  /** What the user types — drives the input label/placeholder. */
  inputLabel: string;
  placeholder: string;
  /** Countries offering this product; absent = every supported country. */
  countries?: string[];
}

export const DEFAULT_BUSINESS_PRODUCT = 'business';

export const BUSINESS_PRODUCTS: readonly BusinessProductDef[] = [
  {
    key: 'business',
    label: 'Business verification',
    inputLabel: 'Registration number',
    placeholder: 'e.g. RC0000000',
  },
  {
    key: 'business-address',
    label: 'Business Address',
    inputLabel: 'Registration number',
    placeholder: 'e.g. 201133333323',
    countries: ['ZA'],
  },
  {
    key: 'business-filings',
    label: 'Company Filings',
    inputLabel: 'Registration number',
    placeholder: 'e.g. CI-ABJ-03-2023-B17-00120',
    countries: ['CI'],
  },
  {
    key: 'business-tax',
    label: 'Business + Tax ID',
    inputLabel: 'Registration number',
    placeholder: 'e.g. RC0000000',
    countries: ['NG'],
  },
  {
    key: 'business-taxid',
    label: 'Tax ID',
    inputLabel: 'Registration number',
    placeholder: 'e.g. RC0000000',
    countries: ['NG'],
  },
  {
    // A TIN is NOT the Tax ID product — different number, different endpoint.
    key: 'business-tin',
    label: 'TIN',
    inputLabel: 'TIN',
    placeholder: 'e.g. 01234567-0001',
    countries: ['NG'],
  },
];

/** Display definition for a product key (unknown keys get a generic fallback). */
export function getBusinessProductDef(key: string): BusinessProductDef {
  return (
    BUSINESS_PRODUCTS.find((p) => p.key === key) ?? {
      key,
      label: key,
      inputLabel: 'Registration number',
      placeholder: 'Enter your registration number',
    }
  );
}

/** The text key for each product's name in the verification type picker. */
const BUSINESS_PRODUCT_LABEL_KEYS: Readonly<Record<string, string>> = {
  business: 'business.product.business',
  'business-address': 'business.product.businessAddress',
  'business-filings': 'business.product.businessFilings',
  'business-tax': 'business.product.businessTax',
  'business-taxid': 'business.product.businessTaxId',
  'business-tin': 'business.product.businessTin',
};

/** A product's name in the flow's language; a product this build does not know reads as its key. */
export function businessProductLabel(key: string, t: TextFn = defaultText): string {
  const textKey = BUSINESS_PRODUCT_LABEL_KEYS[key];
  return textKey ? t(textKey) : getBusinessProductDef(key).label;
}

/** The product keys a business workflow offers (the default when unset). */
export function businessProductsFor(business: WorkflowBusinessConfig | undefined): string[] {
  const products = business?.products;
  return products && products.length > 0 ? products : [DEFAULT_BUSINESS_PRODUCT];
}

/**
 * The products offered for ONE picked country — the configured list narrowed by
 * each product's availability, with the global default as the backstop.
 *
 * The narrowing matters: TIN is Nigeria-only, so offering it after the visitor
 * picks Ghana produces a submission the server refuses.
 */
export function businessProductsForCountry(
  business: WorkflowBusinessConfig | undefined,
  country: string,
): string[] {
  const offered = businessProductsFor(business).filter((key) => {
    const def = BUSINESS_PRODUCTS.find((p) => p.key === key);
    // A key this build does not know is HIDDEN, never offered everywhere: the
    // server rejects a wrong-country pick at verify (product_unsupported), so
    // over-offering dead-ends the applicant, while hiding degrades to the
    // standard lookup until the SDK updates.
    if (!def) return false;
    return !def.countries || def.countries.includes(country);
  });
  return offered.length > 0 ? offered : [DEFAULT_BUSINESS_PRODUCT];
}

/** Registry countries the visitor may pick (primary always included, first). */
export function businessCountriesFor(business: WorkflowBusinessConfig | undefined): string[] {
  if (!business) return [];
  if (business.countries && business.countries.length > 0) {
    return business.countries.includes(business.country)
      ? business.countries
      : [business.country, ...business.countries];
  }
  return [business.country];
}

/** English country name for an ISO-2 code (falls back to the code itself). */
export const businessCountryName = regionCountryName;

/**
 * Whether the resolved config runs the business (KYB) flow.
 *
 * Both halves are required: `subjectType` alone would send a submission with no
 * registry country, which the server rejects. Single source of truth for the
 * gate — the step order, consent routing and submission all read it.
 */
export function isBusinessFlow(config: {
  subjectType?: SubjectType;
  business?: WorkflowBusinessConfig;
  scope?: WorkflowScope | string;
}): boolean {
  // A scoped workflow runs its scope's own steps whoever it is about: a
  // business address, questionnaire or contact check never enters the KYB
  // application (company search, registry lookup, key people, documents).
  if (configScope(config) !== null) return false;
  return config.subjectType === 'business' && !!config.business;
}

/**
 * What a session started with no workflow tells the server it verifies, for
 * KYB without a workflow: the business subject and its registry config, which
 * the server classifies the session by and runs the business submission from.
 * Undefined for a workflow mount (the server takes the published workflow)
 * and for every individual mount, whose /session/start body is then unchanged.
 */
export function businessSessionConfig(config: {
  workflowId?: string;
  subjectType?: SubjectType;
  business?: WorkflowBusinessConfig;
  scope?: WorkflowScope | string;
}): { subjectType: 'business'; business: WorkflowBusinessConfig } | undefined {
  if (config.workflowId || !isBusinessFlow(config)) return undefined;
  return { subjectType: 'business', business: config.business! };
}

/** All key-person roles — the in-scope set when `keyPeople.roles` is unset. */
const KEY_PERSON_ROLES: KeyPersonRole[] = [
  'director',
  'beneficial_owner',
  'signatory',
  'shareholder',
];

/**
 * Whether the business-details step should collect a contact email.
 *
 * Only when invites actually go out by email AND at least one in-scope role
 * needs full KYC — asking for an address the flow will never write to is a
 * field the user fills in for nothing.
 */
export function keyPeopleNeedsContactEmail(business: WorkflowBusinessConfig | undefined): boolean {
  const keyPeople = business?.keyPeople;
  if (!keyPeople?.enabled || keyPeople.invite?.channel !== 'email') return false;
  const roles = keyPeople.roles && keyPeople.roles.length > 0 ? keyPeople.roles : KEY_PERSON_ROLES;
  return roles.some(
    (role) => (keyPeople.perRole?.[role] ?? keyPeople.level ?? 'screening_only') === 'full_kyc',
  );
}

/**
 * Effective per-field company-profile mode.
 *
 * `collectCompanyInfo: false` turns the whole section off; an unlisted field is
 * 'optional'. Mirrors the server's resolution exactly — a mismatch here means
 * either a field the user cannot fill or a 422 they cannot act on.
 */
export function companyInfoFieldModes(
  business: WorkflowBusinessConfig | undefined,
): Record<CompanyInfoField, CompanyInfoMode> {
  const off = business?.collectCompanyInfo === false;
  const modes = business?.companyInfo ?? {};
  // Built from the field list so adding one on the server means adding it in a
  // single place here, rather than a line that is easy to forget.
  return Object.fromEntries(
    COMPANY_INFO_FIELDS.map((f) => [f, off ? 'off' : (modes[f] ?? 'optional')]),
  ) as Record<CompanyInfoField, CompanyInfoMode>;
}

/** Company-profile fields still missing that the workflow marks required. */
export function missingRequiredCompanyInfo(
  business: WorkflowBusinessConfig | undefined,
  values: Partial<Record<CompanyInfoField, string>>,
): CompanyInfoField[] {
  const modes = companyInfoFieldModes(business);
  return (Object.keys(modes) as CompanyInfoField[]).filter(
    (field) => modes[field] === 'required' && (values[field] ?? '').trim() === '',
  );
}
