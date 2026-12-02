// ---------------------------------------------------------------------------
// The bank account step's entry across a resumed session.
//
// The entry rides session progress (`data.bankAccount`) with exactly what the
// submission needs, the same way the ID number does, so a run closed after the
// step and continued later still submits the account (2026-12-01: a resumed run
// lost it and its verification had no bank result).
//
// Restored validate-and-drop: a malformed or old snapshot restores nothing and
// never breaks the flow. An entry restores only while the workflow's step is
// still on and still offers its country, and only when it still passes the
// step's own field checks. One that was saved but cannot be restored sends a
// person who had moved past the step back to it, so the step asks again
// instead of the run submitting without an account.
//
// The screen does not record a skip (an optional step skipped leaves no entry),
// so nothing is restored for one: a skipped optional step stays skipped.
//
// Same rule as the web SDK's lib/bank-account-resume.ts and the Flutter SDK's
// config/bank_account_resume.dart. Change all three together.
// ---------------------------------------------------------------------------

import {
  bankAccountStepFor,
  isBankAccountCountry,
  validateBankAccount,
  type BankAccountEntry,
  type BankAccountField,
  type BankAccountFieldKey,
  type BankAccountValues,
  type WorkflowBankAccountConfig,
} from '../config/bankAccount';

/** The entry as session progress carries it: what the submission needs, nothing more. */
export interface SavedBankAccount {
  country: string;
  bankCode: string;
  bankName: string;
  values: BankAccountValues;
}

/**
 * Each field the entry can carry, checked as the step checks it. The served
 * lengths and choices are not known offline; the server checks those again at
 * submit and its refusal sends the person back to the step.
 */
const FIELD_RULES: Readonly<Record<BankAccountFieldKey, BankAccountField>> = {
  accountNumber: { key: 'accountNumber', label: 'Account number', kind: 'digits' },
  accountType: { key: 'accountType', label: 'Account type', kind: 'text' },
  idNumber: { key: 'idNumber', label: 'ID number', kind: 'digits' },
  registrationNumber: { key: 'registrationNumber', label: 'Registration number', kind: 'text' },
};

const FIELD_KEYS = Object.keys(FIELD_RULES) as BankAccountFieldKey[];

/** Steps a person's flow reaches only after the bank account step. */
const AFTER_BANK_ACCOUNT: ReadonlySet<string> = new Set(['questionnaire', 'submitted']);

/** Steps a business's flow reaches only after the bank account step: the rest of its section, then the applicant's own capture. */
const AFTER_BANK_ACCOUNT_BUSINESS: ReadonlySet<string> = new Set([
  'questionnaire',
  'business-key-people',
  'applicant-role',
  'country-select',
  'id-type',
  'document-capture',
  'id-input',
  'nfc',
  'liveness',
  'submitted',
]);

/** PURE. The progress copy of an entry, or nothing when there is none. */
export function bankAccountProgress(entry: BankAccountEntry | null | undefined): SavedBankAccount | undefined {
  if (!entry) return undefined;
  const values: BankAccountValues = {};
  for (const key of FIELD_KEYS) {
    const value = entry.values[key];
    if (typeof value === 'string') values[key] = value;
  }
  return { country: entry.country, bankCode: entry.bankCode, bankName: entry.bankName, values };
}

/**
 * PURE. The saved entry, when it can be submitted on this flow: the step is
 * on, its country is still offered, and every value passes the step's checks.
 * Anything else is null.
 */
export function restoredBankAccount(
  raw: unknown,
  block: WorkflowBankAccountConfig | undefined,
): BankAccountEntry | null {
  const step = bankAccountStepFor(block);
  if (!step || !raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const saved = raw as Record<string, unknown>;
  const { country, bankCode, bankName } = saved;
  if (!isBankAccountCountry(country) || !step.countries.includes(country)) return null;
  if (typeof bankCode !== 'string' || !bankCode.trim() || typeof bankName !== 'string') return null;
  const rawValues = saved['values'];
  if (!rawValues || typeof rawValues !== 'object' || Array.isArray(rawValues)) return null;
  const values: BankAccountValues = {};
  for (const key of FIELD_KEYS) {
    const value = (rawValues as Record<string, unknown>)[key];
    if (value === undefined) continue;
    if (typeof value !== 'string') return null;
    values[key] = value;
  }
  // The account number is always asked; the others only where the country asks them.
  const fields = FIELD_KEYS.filter((key) => key === 'accountNumber' || key in values).map((key) => FIELD_RULES[key]);
  if (Object.keys(validateBankAccount(fields, { bankCode, values })).length > 0) return null;
  return { country, bankCode, bankName, values };
}

/**
 * PURE. Where to resume: the bank account step when an entry was saved but
 * cannot be restored while the step is still on and the saved step lies past
 * it, else the saved step.
 */
export function bankAccountResumeStep<S extends string | undefined>(
  step: S,
  facts: {
    saved: unknown;
    restored: BankAccountEntry | null;
    block: WorkflowBankAccountConfig | undefined;
    business: boolean;
  },
): S | 'bank-account' {
  if (facts.restored || facts.saved === undefined || facts.saved === null) return step;
  if (!bankAccountStepFor(facts.block) || !step) return step;
  const after = facts.business ? AFTER_BANK_ACCOUNT_BUSINESS : AFTER_BANK_ACCOUNT;
  return after.has(step) ? 'bank-account' : step;
}
