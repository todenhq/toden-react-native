import { isValidContactEmail } from './contact';
import { isValidWebsite } from './website';
import { isFutureIsoDate, todayIsoDate } from '../lib/calendar';
import type { CompanyInfoField, CompanyInfoMode } from '../types/business';
import type { BusinessCheckState, BusinessState } from '../store/state';

// ---------------------------------------------------------------------------
// Per-phase validity for the business-details step (200-line rule split).
//
// Gated per phase: on the pick screen the detail fields do not exist yet, so
// holding Continue until they are filled would be waiting on inputs that are
// not on screen. Empty is fine (optional unless the workflow says otherwise);
// a malformed value is not. Mirrors the web SDK's isFormValid exactly.
// ---------------------------------------------------------------------------

export function businessDetailsValid(input: {
  phase: 'pick' | 'details';
  business: BusinessState;
  modes: Record<CompanyInfoField, CompanyInfoMode>;
  product: string | null | undefined;
  numberValid: boolean;
  nameRequired: boolean;
  showContactEmail: boolean;
  /** A register asked one region at a time, with no region picked yet. */
  regionMissing?: boolean;
  /** Today as `YYYY-MM-DD` (tests); the device's today when left out. */
  today?: string;
}): boolean {
  const { business, modes } = input;
  const pickValid =
    !!input.product &&
    input.numberValid &&
    !input.regionMissing &&
    (!input.nameRequired || business.registrationName.trim() !== '');
  if (input.phase === 'pick') return pickValid;

  const showCompanyInfo = Object.values(modes).some((m) => m !== 'off');
  const contactEmailValid =
    business.contactEmail.trim() === '' || isValidContactEmail(business.contactEmail.trim());
  const businessEmailValid =
    business.email.trim() === '' || isValidContactEmail(business.email.trim());
  const companyInfoComplete = (Object.keys(modes) as CompanyInfoField[]).every(
    (f) => modes[f] !== 'required' || business[f].trim() !== '',
  );
  // No company is incorporated after today (Core refuses it with 422
  // `invalid_company_info`).
  const incorporationDateValid =
    modes.dateOfIncorporation === 'off' ||
    !isFutureIsoDate(business.dateOfIncorporation, input.today ?? todayIsoDate());
  return (
    pickValid &&
    (!input.showContactEmail || contactEmailValid) &&
    (!showCompanyInfo ||
      (businessEmailValid && isValidWebsite(business.website) && companyInfoComplete && incorporationDateValid))
  );
}

/** Whether the check panel has anything to say. Found/skipped/idle stay
 *  silent, and so does 'checking' — the loader lives INSIDE the Continue
 *  button, since that is the thing the person just pressed. */
export function checkPanelVisible(status: BusinessCheckState['status']): boolean {
  return (
    status === 'not_found' ||
    status === 'register_gap' ||
    status === 'limit_reached' ||
    status === 'unavailable'
  );
}
