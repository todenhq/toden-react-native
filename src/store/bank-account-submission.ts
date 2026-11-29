import { isBusinessFlow } from '../config/business';
import { bankAccountPayload, bankAccountStepFor } from '../config/bankAccount';
import type { VerificationState } from './state';

/**
 * The country the step starts on: the ID's on a person's flow, the registry's
 * on a business's. The person can pick another the workflow offers.
 */
export function bankAccountCountryOf(
  state: Pick<VerificationState, 'config' | 'selectedCountry' | 'business'>,
): string | null | undefined {
  if (isBusinessFlow(state.config)) return state.business.country ?? state.config.business?.country;
  return state.selectedCountry ?? state.config.country;
}

// The bank account step's part of the /verify body (config/bankAccount.ts).

/** The `/verify` bank account block, or nothing when the flow has no step here or the person skipped it. */
export function bankAccountBlock(state: VerificationState): { bankAccount?: ReturnType<typeof bankAccountPayload> } {
  const step = bankAccountStepFor(state.config.bankAccount);
  if (!step || !state.bankAccount || !step.countries.includes(state.bankAccount.country)) return {};
  return { bankAccount: bankAccountPayload(state.bankAccount) };
}
