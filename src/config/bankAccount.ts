// ---------------------------------------------------------------------------
// The bank account step: after the identity capture, the person picks their
// bank and types their account number, and the server asks the bank whether
// the account is held in the name their identity check established.
//
// The workflow decides (its `bankAccount` block; absent or `enabled: false`
// means no step). The server serves the block only while the feature is on
// for the organisation, and re-checks everything at submit: this module only
// decides whether to show the step and catches what a person can fix before
// they spend a round trip.
//
//   - the person picks the account's country among the workflow's countries
//     (NG, KE, ZA), starting on their ID's (or the business's registry's)
//     when it is one of them. On a multi-ID flow the step comes once, after
//     every ID, and the server checks the account against every ID that passed
//   - the fields each country needs come from the server with its bank list
//     (South Africa also asks the account type and who holds the account)
// ---------------------------------------------------------------------------

import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

export const BANK_ACCOUNT_COUNTRIES = ['NG', 'KE', 'ZA'] as const;
export type BankAccountCountry = (typeof BANK_ACCOUNT_COUNTRIES)[number];

/** The workflow's `bankAccount` block, as the server serves it. */
export interface WorkflowBankAccountConfig {
  enabled?: boolean;
  /** Absent means required: the person cannot continue without an account. */
  required?: boolean;
  /** The countries offered; absent means all three. */
  countries?: BankAccountCountry[];
  closeMatch?: 'approve' | 'review';
  noMatch?: 'review' | 'decline';
}

/** One bank the person can pick, with the code the submission sends. */
export interface Bank {
  code: string;
  name: string;
  /** A public URL of the bank's logo, or null (and absent from older servers) when there is none: a bank icon is drawn instead. */
  logo?: string | null;
  /** The colour the logo is known by (`#rrggbb`), for the ring around it; null or absent where there is none. */
  logoColor?: string | null;
}


/**
 * One field a bank account check needs, as the server serves it with the bank
 * list (GET /bank-account/banks): what each country's banks check, for a
 * person or a business. The screen draws these; it hard-codes none.
 */
export type BankAccountFieldKey = 'accountNumber' | 'accountType' | 'idNumber' | 'registrationNumber';
export interface BankAccountField {
  key: BankAccountFieldKey;
  label: string;
  kind: 'digits' | 'text' | 'select';
  minLength?: number;
  maxLength?: number;
  options?: Array<{ value: string; label: string }>;
  placeholder?: string;
  hint?: string;
}

export type BankAccountValues = Partial<Record<BankAccountFieldKey, string>>;

/** What the person entered. */
export interface BankAccountEntry {
  /** The account's country, picked on the step. */
  country: BankAccountCountry;
  bankCode: string;
  bankName: string;
  /** Each field's value, by its key. */
  values: BankAccountValues;
}

/** Whether a value is one of the countries a bank account can be checked in. */
export function isBankAccountCountry(value: unknown): value is BankAccountCountry {
  return typeof value === 'string' && (BANK_ACCOUNT_COUNTRIES as readonly string[]).includes(value);
}

/**
 * The step for this flow: whether it is required and the countries an account
 * can be in, or null when there is none (no block, or switched off). A
 * multi-ID flow has it too, once, after every ID.
 */
export function bankAccountStepFor(
  block: WorkflowBankAccountConfig | undefined,
): { required: boolean; countries: readonly BankAccountCountry[] } | null {
  if (!block || block.enabled !== true) return null;
  const countries = BANK_ACCOUNT_COUNTRIES.filter((c) => !block.countries?.length || block.countries.includes(c));
  return { required: block.required !== false, countries };
}

/** The country the step starts on: the ID's (or registry's) when offered, else the first offered. */
export function startingBankCountry(
  countries: readonly BankAccountCountry[],
  preferred: string | null | undefined,
): BankAccountCountry {
  return isBankAccountCountry(preferred) && countries.includes(preferred) ? preferred : countries[0]!;
}

/**
 * The fields to ask. Who holds a South African account is checked against
 * the verified identity when that identity already gives it: a person's South
 * African national ID (the 13-digit number; a passport's number is not it; on
 * a multi-ID flow, any of their IDs), a business's South African registry.
 * Then the step does not ask again.
 */
export function fieldsToAsk(
  fields: readonly BankAccountField[],
  verified: {
    country: string | null | undefined;
    idType: string | null | undefined;
    business: boolean;
    /** A multi-ID flow's committed IDs (the picked one is cleared once the last is committed). */
    slots?: ReadonlyArray<{ idType: string }>;
  },
): BankAccountField[] {
  if (verified.country !== 'ZA') return [...fields];
  if (verified.business) return fields.filter((f) => f.key !== 'registrationNumber');
  const idTypes = [verified.idType, ...(verified.slots ?? []).map((slot) => slot.idType)];
  return idTypes.includes('national-id') ? fields.filter((f) => f.key !== 'idNumber') : [...fields];
}

/** A digits field as the server reads it: spaces and dashes removed. */
export function cleanDigits(value: string): string {
  return value.replace(/[\s-]/g, '');
}

/** PURE. A label inside a sentence: "Account number" reads "account number", "South African ID number" keeps its capitals. */
function inSentence(label: string): string {
  return /\s[A-Z]/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1);
}

/** PURE. The field named in a sentence: "the account number". */
function theField(field: BankAccountField, t: TextFn): string {
  return t('bankAccount.field.the', { field: inSentence(field.label) });
}

/** PURE. What a choice field says while nothing is chosen, when the server gives no placeholder. */
export function bankAccountSelectHint(field: BankAccountField, t: TextFn = defaultText): string {
  return field.placeholder ?? t('bankAccount.field.choose', { field: theField(field, t) });
}

/** PURE. A length rule in words: "13 digits", "6 to 16 digits", "2 to 40 characters". The web SDK's lengthWords. */
function lengthWords(field: BankAccountField, t: TextFn): string | null {
  const { minLength: min, maxLength: max } = field;
  const unit = t(field.kind === 'digits' ? 'bankAccount.unit.digits' : 'bankAccount.unit.characters');
  if (min != null && max != null) {
    return min === max ? t('bankAccount.length.exact', { count: min, unit }) : t('bankAccount.length.range', { min, max, unit });
  }
  if (min != null) return t('bankAccount.length.atLeast', { min, unit });
  if (max != null) return t('bankAccount.length.atMost', { max, unit });
  return null;
}

/** PURE. What is wrong with one field's value, in words a person can act on; null when it can be sent. */
function fieldProblem(field: BankAccountField, raw: string | undefined, t: TextFn): string | null {
  const value = field.kind === 'digits' ? cleanDigits(raw ?? '') : (raw ?? '').trim();
  if (field.kind === 'select') {
    return field.options?.some((o) => o.value === value) ? null : t('bankAccount.error.choose', { field: theField(field, t) });
  }
  const { minLength: min, maxLength: max } = field;
  const length = lengthWords(field, t);
  const words = length
    ? t('bankAccount.error.enterLength', { field: theField(field, t), length })
    : t('bankAccount.error.enter', { field: theField(field, t) });
  if (!value) return words;
  if (field.kind === 'digits' && !/^\d+$/.test(value)) return words;
  if ((min && value.length < min) || (max && value.length > max)) return words;
  return null;
}

/** What is wrong with the entry, keyed by field (and `bank`). Empty when it can be sent. */
export function validateBankAccount(
  fields: readonly BankAccountField[],
  entry: { bankCode?: string; values: BankAccountValues },
  t: TextFn = defaultText,
): Partial<Record<BankAccountFieldKey | 'bank', string>> {
  const errors: Partial<Record<BankAccountFieldKey | 'bank', string>> = {};
  if (!entry.bankCode) errors.bank = t('bankAccount.error.chooseBank');
  for (const field of fields) {
    const problem = fieldProblem(field, entry.values[field.key], t);
    if (problem) errors[field.key] = problem;
  }
  return errors;
}

/** The `/verify` block for an entry: the account's country, the bank and each value entered, digits cleaned. */
export function bankAccountPayload(entry: BankAccountEntry): {
  country: BankAccountCountry; bankCode: string; accountNumber: string; accountType?: string; idNumber?: string; registrationNumber?: string;
} {
  const { values } = entry;
  return {
    country: entry.country,
    bankCode: entry.bankCode,
    accountNumber: cleanDigits(values.accountNumber ?? ''),
    ...(values.accountType ? { accountType: values.accountType } : {}),
    ...(values.idNumber ? { idNumber: cleanDigits(values.idNumber) } : {}),
    ...(values.registrationNumber ? { registrationNumber: values.registrationNumber.trim() } : {}),
  };
}
