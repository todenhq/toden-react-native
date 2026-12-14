// ---------------------------------------------------------------------------
// A company the register cannot find can still continue.
//
// A register that cannot find a company is not proof it does not exist, so in
// a KYB flow the server adds `registerGap` to a `found: false` answer from
// `POST /business/select`: the company details the applicant must type in
// instead (`requiredFields`). The flow continues, and on the details screen
// each of those fields is shown and required, whatever the workflow set for
// it; nothing is prefilled, because there is no record. The workflow decides
// the outcome, and the server enforces the same fields at submission (422
// `missing_company_info`). Without `registerGap` (an older server),
// `found: false` still stops the flow, exactly as before.
//
// The applicant can also choose to type the company in from the start ("Not in
// the registry?" under the search). The check then settles as `manual`: no
// register is asked when they continue (Core checks the number at submission),
// nothing is prefilled, no "could not find" note shows, and the details screen
// requires the same fields as a gap with no list (the fallback below), the
// registration number as always. Going back to the search clears it.
//
// Mirrors the web SDK's lib/business-register-gap.ts and the Flutter SDK's
// config/business_register_gap.dart. Change all three together.
// ---------------------------------------------------------------------------

import { COMPANY_INFO_FIELDS, type CompanyInfoField, type CompanyInfoMode } from '../types/business';
import type { BusinessCheckState } from '../store/state';

/** A field a register gap can require: a company-profile field, or the
 *  registered business name. */
export type RegisterGapField = CompanyInfoField | 'registrationName';

/** What the details screen asks for when the server names no fields. */
export const REGISTER_GAP_FALLBACK_FIELDS: readonly RegisterGapField[] = [
  'registrationName',
  'address',
  'dateOfIncorporation',
  'companyType',
];

function isRegisterGapField(value: unknown): value is RegisterGapField {
  return (
    value === 'registrationName' ||
    (COMPANY_INFO_FIELDS as readonly unknown[]).includes(value)
  );
}

/**
 * The fields a `found: false` answer asks the applicant to type in, or null
 * when it carries no `registerGap` (an older server: the flow stops). A key
 * this SDK has no input for is dropped, since nobody could fill it; an empty
 * list falls back to the name, address, incorporation date and company type.
 */
export function registerGapRequiredFields(res: { found?: boolean; registerGap?: unknown }): RegisterGapField[] | null {
  const gap = res.registerGap;
  if (!gap || typeof gap !== 'object' || Array.isArray(gap)) return null;
  const served = (gap as { requiredFields?: unknown }).requiredFields;
  const fields = Array.isArray(served) ? [...new Set(served.filter(isRegisterGapField))] : [];
  return fields.length > 0 ? fields : [...REGISTER_GAP_FALLBACK_FIELDS];
}

/** Whether the applicant chose to type the company in rather than pick it
 *  from the search: the register is not asked until submission, and a change
 *  to the number or country keeps the choice (it is not an answer about a
 *  company, so there is nothing stale to clear). */
export function isManualEntry(status: BusinessCheckState['status']): boolean {
  return status === 'manual';
}

/** The fields the details screen must have typed in, or null when the
 *  workflow's own requirements stand: what a register gap asked for, or the
 *  fallback list when the applicant chose to type the company in. */
function typedInFields(
  check: Pick<BusinessCheckState, 'status' | 'registerGapRequiredFields'>,
): readonly RegisterGapField[] | null {
  if (isManualEntry(check.status)) return REGISTER_GAP_FALLBACK_FIELDS;
  return check.status === 'register_gap' ? check.registerGapRequiredFields : null;
}

/** Whether the company information section says its details are checked
 *  against the register's record. Not when the register could not find the
 *  company or the applicant typed it in: nothing came from a register. */
export function registerRecordNoteShown(status: BusinessCheckState['status']): boolean {
  return status !== 'manual' && status !== 'register_gap';
}

/** Whether a settled check lets the applicant past the details step. */
export function businessCheckContinues(status: BusinessCheckState['status']): boolean {
  return status !== 'not_found';
}

/** What the details screen requires: each company field's mode, and whether
 *  the registered name is required. */
export interface DetailsRequirements {
  modes: Record<CompanyInfoField, CompanyInfoMode>;
  nameRequired: boolean;
}

/**
 * The details screen's requirements once the register has answered (or the
 * applicant chose to type the company in). While the register could not find
 * the company, every field it asked for is shown and required, even one the
 * workflow had optional or off; typed in by choice, the fallback fields are;
 * otherwise the workflow's own requirements stand.
 */
export function detailsRequirementsForCheck(
  base: DetailsRequirements,
  check: Pick<BusinessCheckState, 'status' | 'registerGapRequiredFields'>,
): DetailsRequirements {
  const fields = typedInFields(check);
  if (!fields || fields.length === 0) return base;
  const modes = { ...base.modes };
  for (const field of fields) {
    if (field !== 'registrationName') modes[field] = 'required';
  }
  return { modes, nameRequired: base.nameRequired || fields.includes('registrationName') };
}
