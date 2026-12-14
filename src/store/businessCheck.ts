import type { BusinessCheckResult, VerificationState } from './state';
import { EMPTY_BUSINESS_CHECK } from './state';
import { selectOwnershipPending } from '../config/ownershipPending';
import { businessCheckContinues, isManualEntry, registerGapRequiredFields } from '../config/businessRegisterGap';
import { REGION_NOT_LISTED, regionChange } from '../config/businessRegion';

// ---------------------------------------------------------------------------
// The paid registry check at SELECTION, split from verificationStore.ts (200-line rule).
//
// Run when the applicant confirms their company, so the register answers
// BEFORE the details screen asks them to confirm what it said — and its key
// people arrive before that step asks for them. Only a definitive "not on the
// register" stops the flow: everything else (a short balance, an outage, a
// spent lookup budget) continues and is checked at submission, exactly as it
// was before this existed. A "not found" the server lets continue names the
// company details to type in instead (config/businessRegisterGap.ts) and
// continues too. Mirrors the web SDK's useBusinessCheck; keep the
// two in lockstep.
// ---------------------------------------------------------------------------

type Set = (partial: Partial<VerificationState> | ((s: VerificationState) => Partial<VerificationState>)) => void;

export async function runBusinessCheck(
  get: () => VerificationState,
  set: Set,
): Promise<BusinessCheckResult> {
  const s = get();
  // Typed in by choice: the register is asked by number at submission.
  if (isManualEntry(s.businessCheck.status)) return { canContinue: true, company: null };
  const registrationNumber = s.business.registrationNumber?.trim();
  if (!registrationNumber) return { canContinue: true, company: null };

  // Already checked this exact company — do not pay to be told again.
  //
  // Only a SETTLED answer is reused. 'unavailable' is deliberately not one: an
  // outage said nothing about the company, so a repeat press retries the
  // register rather than replaying the outage. And a remembered answer keeps
  // its meaning: a stored not_found still blocks, and a stored register_gap
  // still continues with the fields it asked for.
  // The test result picked outside production is part of the question: the
  // same company asked as "not found" is a different answer (production
  // ignores the pin). Mirrors the web SDK.
  const pin = s.business.sandboxOutcome;
  const normalized = `${registrationNumber.toUpperCase()}${pin ? `#${pin}` : ''}`;
  const settled =
    s.businessCheck.status !== 'idle' &&
    s.businessCheck.status !== 'checking' &&
    s.businessCheck.status !== 'unavailable';
  if (s.businessCheck.checkedNumber === normalized && settled) {
    return {
      canContinue: businessCheckContinues(s.businessCheck.status),
      company: s.businessCheck.company,
    };
  }

  // No session means no anchor for the charge, so there is nothing to run
  // against. The check happens at submission, exactly as it did before.
  if (!s.sessionId) return { canContinue: true, company: null };

  set((cur) => ({
    businessCheck: {
      ...cur.businessCheck,
      status: 'checking',
      checkedNumber: normalized,
      ownershipPending: false,
      registerGapRequiredFields: null,
    },
  }));
  try {
    const res = await s.api.businessSelect({
      sessionId: s.sessionId,
      country: s.business.country || s.config.business?.country || '',
      ...(s.business.subdivisionCode.trim()
        ? { subdivisionCode: s.business.subdivisionCode.trim() }
        : {}),
      ...(s.business.registrationName.trim()
        ? { registrationName: s.business.registrationName.trim() }
        : {}),
      ...(s.business.product ? { product: s.business.product } : {}),
      // The check the flow follows gets the test result the submission carries.
      ...(pin ? { sandboxOutcome: pin } : {}),
      registrationNumber,
    });

    if (!res.checked) {
      // The organisation could not be charged. Not the applicant's problem and
      // not something they can fix, so it is not shown as an error — the flow
      // continues and the check runs at submission. `lookup_limit_reached` is
      // the one they DID cause, by re-picking company after company, and the
      // one they can act on: check the number rather than keep trying.
      set((cur) => ({
        businessCheck: {
          ...cur.businessCheck,
          status: res.reason === 'lookup_limit_reached' ? 'limit_reached' : 'skipped',
        },
      }));
      return { canContinue: true, company: null };
    }

    if (!res.found) {
      // The server lets the company continue on details typed in by hand, and
      // names the ones it needs; the workflow decides the outcome.
      const requiredFields = registerGapRequiredFields(res);
      if (requiredFields) {
        set((cur) => ({
          businessCheck: {
            ...cur.businessCheck,
            status: 'register_gap',
            company: null,
            officers: [],
            registerGapRequiredFields: requiredFields,
          },
        }));
        return { canContinue: true, company: null };
      }
      // Without that (an older server), a definitive "not on the register" is
      // worth stopping for: continuing would spend the applicant's time on
      // documents for a company that will fail anyway.
      set((cur) => ({
        businessCheck: { ...cur.businessCheck, status: 'not_found', company: null, officers: [] },
      }));
      return { canContinue: false, company: null };
    }

    // ownershipPending is about the owners, not the company record.
    const { keyPeople, ownershipPending, ...company } = res.business!;
    set((cur) => ({
      businessCheck: {
        ...cur.businessCheck,
        status: 'found',
        company,
        officers: keyPeople ?? [],
        // The register is still sending the shareholders: the prefill has no
        // owners yet, and the key-people step says so.
        ownershipPending: selectOwnershipPending({ ownershipPending }),
      },
    }));
    return { canContinue: true, company };
  } catch {
    // A register outage is NOT "this company does not exist" — telling the
    // applicant their business is unregistered on the strength of a 503 is the
    // one wrong answer here. Retryable, and it never blocks: the check still
    // happens at submission.
    set((cur) => ({ businessCheck: { ...cur.businessCheck, status: 'unavailable' } }));
    return { canContinue: true, company: null };
  }
}

/** Back to square one — called when WHICH company this is about changes. A
 *  company typed in by choice stays typed in: that choice is not an answer
 *  about the old company. */
export function resetBusinessCheck(set: Set): void {
  set((s) => (isManualEntry(s.businessCheck.status) ? {} : { businessCheck: { ...EMPTY_BUSINESS_CHECK } }));
}

/**
 * The applicant chose to type the company in (on), or went back to the search
 * (off). Either way nothing a register said is kept. Back to the search drops
 * the number and name typed for the company, so the search shows rather than
 * a picked card. Outside production nothing asks a real register: a company
 * typed in because the search had nothing answers "not found" at submission,
 * as production would (unless a test result is already picked), and going
 * back unpins it and drops a "region isn't listed" answer (that answer is
 * this choice). Mirrors the web and Flutter SDKs.
 */
export function setManualEntry(get: () => VerificationState, set: Set, on: boolean): void {
  const s = get();
  const business = { ...s.business };
  if (!on) {
    business.registrationNumber = '';
    business.registrationName = '';
    business.regionNotListed = false;
  }
  if (s.serverConfig.environment !== 'PRODUCTION' && (!on || !business.sandboxOutcome)) {
    business.sandboxOutcome = on ? 'not_found' : '';
  }
  set({ business, businessCheck: { ...EMPTY_BUSINESS_CHECK, status: on ? 'manual' : 'idle' } });
}

/**
 * A region select value. "My state or region isn't listed" is the typed-in
 * path (as "Not in the registry?" is, pin included) with no region; a listed
 * region clears it and stays on whichever screen is showing; '' clears both
 * (a country change). See config/businessRegion.ts.
 */
export function setRegion(get: () => VerificationState, set: Set, value: string): void {
  if (value === REGION_NOT_LISTED && !isManualEntry(get().businessCheck.status)) setManualEntry(get, set, true);
  set((s) => ({ business: { ...s.business, ...regionChange(value) } }));
}
