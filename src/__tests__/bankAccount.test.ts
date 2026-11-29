import {
  bankAccountPayload,
  bankAccountStepFor,
  cleanDigits,
  fieldsToAsk,
  startingBankCountry,
  validateBankAccount,
  type BankAccountField,
} from '../config/bankAccount';
import { buildStepOrder, nextStepInOrder, type StepOrderOptions } from '../config/stepOrder';
import { recoveryStepFor } from '../lib/submit-recovery';
import { bankAccountBlock, bankAccountCountryOf } from '../store/bank-account-submission';
import type { VerificationState } from '../store/state';

// ─── The bank account step ────────────────────────────────────────────────────
//
// Shown only when the workflow asks and the ID's country is one a bank account
// can be checked in; on a multi-ID flow too, once, after every ID. Before the questionnaire. What a
// person can fix is caught before the round trip; the account rides /verify in
// the ID's own country, and a refusal about it lands back on the step.

const options: StepOrderOptions = {
  isBusiness: false, hasDocCapture: true, hasNfc: false, hasLiveness: true, hasCountrySelect: false,
  hasEmailVerification: false, hasPhoneVerification: false, hasPoa: false, hasSupportingDocuments: false,
  hasAddressCollection: false, hasQuestionnaire: true,
};

describe('whether the flow has the step', () => {
  it('follows the workflow, with the countries it offers, required unless it says not', () => {
    expect(bankAccountStepFor({ enabled: true })).toEqual({ required: true, countries: ['NG', 'KE', 'ZA'] });
    expect(bankAccountStepFor({ enabled: true, required: false, countries: ['ZA', 'KE'] }))
      .toEqual({ required: false, countries: ['KE', 'ZA'] });
    expect(bankAccountStepFor({ enabled: false })).toBeNull();
    expect(bankAccountStepFor(undefined)).toBeNull();
  });

  it('comes once on a multi-ID flow, after the last ID and the selfie', () => {
    // The capture leg appears once in the order and is walked per ID; the
    // last ID's commit carries on to the selfie, then here.
    const order = buildStepOrder({ ...options, hasBankAccount: true });
    expect(order.filter((step) => step === 'bank-account')).toHaveLength(1);
    expect(nextStepInOrder('liveness', { ...options, hasBankAccount: true })).toBe('bank-account');
    expect(nextStepInOrder('bank-account', { ...options, hasBankAccount: true })).toBe('questionnaire');
  });

  it("starts on the ID's country when it is offered, else the first offered", () => {
    expect(startingBankCountry(['NG', 'KE', 'ZA'], 'KE')).toBe('KE');
    expect(startingBankCountry(['NG', 'KE'], 'GH')).toBe('NG');
    expect(startingBankCountry(['ZA'], 'NG')).toBe('ZA');
  });

  it('comes after the identity and address steps, before the questionnaire', () => {
    expect(buildStepOrder({ ...options, hasPoa: true, hasBankAccount: true }).slice(-4))
      .toEqual(['proof-of-address', 'bank-account', 'questionnaire', 'submitted']);
    expect(buildStepOrder(options)).not.toContain('bank-account');
  });
});

// The fields as the server serves them (kyc-core lib/bank-account/fields.ts).
const NG_FIELDS: BankAccountField[] = [{ key: 'accountNumber', label: 'Account number', kind: 'digits', minLength: 10, maxLength: 10 }];
const ZA_PERSON: BankAccountField[] = [
  { key: 'accountNumber', label: 'Account number', kind: 'digits', minLength: 6, maxLength: 16 },
  { key: 'accountType', label: 'Account type', kind: 'select', options: [{ value: 'current', label: 'Current' }, { value: 'savings', label: 'Savings' }] },
  { key: 'idNumber', label: 'South African ID number', kind: 'digits', minLength: 13, maxLength: 13 },
];

describe('what the person entered, against the fields the server asks for', () => {
  it('wants a bank and a 10-digit number in Nigeria, ignoring spaces and dashes', () => {
    expect(validateBankAccount(NG_FIELDS, { bankCode: '058', values: { accountNumber: '012-345 6789' } })).toEqual({});
    expect(validateBankAccount(NG_FIELDS, { values: { accountNumber: '12345' } })).toEqual({
      bank: 'Choose your bank.', accountNumber: 'Enter the account number: 10 digits.',
    });
  });

  it("wants South Africa's account type and the holder's ID number", () => {
    expect(validateBankAccount(ZA_PERSON, { bankCode: '470010', values: { accountNumber: '1443535328' } })).toEqual({
      accountType: 'Choose the account type.', idNumber: 'Enter the South African ID number: 13 digits.',
    });
    expect(validateBankAccount(ZA_PERSON, {
      bankCode: '470010', values: { accountNumber: '1443535328', accountType: 'savings', idNumber: '820317 0496 089' },
    })).toEqual({});
  });

  it('does not ask for the ID number the South African national ID already gives', () => {
    const keys = (country: string, idType: string) => fieldsToAsk(ZA_PERSON, { country, idType, business: false }).map((f) => f.key);
    expect(keys('ZA', 'national-id')).toEqual(['accountNumber', 'accountType']);
    // A passport's number is not the ID number the banks check.
    expect(keys('ZA', 'passport')).toEqual(['accountNumber', 'accountType', 'idNumber']);
    expect(keys('NG', 'bvn')).toEqual(['accountNumber', 'accountType', 'idNumber']);
  });

  it('does not ask for it when any of a multi-ID flow\'s IDs is the South African national ID', () => {
    const slots = (...idTypes: string[]) => idTypes.map((idType) => ({ idType }));
    const keys = (idTypes: string[]) =>
      fieldsToAsk(ZA_PERSON, { country: 'ZA', idType: null, slots: slots(...idTypes), business: false }).map((f) => f.key);
    expect(keys(['passport', 'national-id'])).toEqual(['accountNumber', 'accountType']);
    expect(keys(['passport', 'drivers-license'])).toEqual(['accountNumber', 'accountType', 'idNumber']);
  });

  it('sends the picked country and every value entered, digits cleaned', () => {
    expect(cleanDigits('012 345-6789')).toBe('0123456789');
    expect(bankAccountPayload({ country: 'NG', bankCode: '058', bankName: 'GT Bank', values: { accountNumber: '012 345 6789' } }))
      .toEqual({ country: 'NG', bankCode: '058', accountNumber: '0123456789' });
    expect(bankAccountPayload({
      country: 'ZA', bankCode: '470010', bankName: 'Capitec', values: { accountNumber: '1443535328', accountType: 'savings', idNumber: '8203170496089' },
    })).toEqual({ country: 'ZA', bankCode: '470010', accountNumber: '1443535328', accountType: 'savings', idNumber: '8203170496089' });
  });
});

describe('the submission', () => {
  const state = (over: Partial<VerificationState>): VerificationState => ({
    selectedCountry: 'NG',
    config: { bankAccount: { enabled: true } },
    bankAccount: { country: 'NG', bankCode: '058', bankName: 'GT Bank', values: { accountNumber: '0123456789' } },
    ...over,
  }) as unknown as VerificationState;

  it('carries the account in the country the person picked, whatever their ID country', () => {
    expect(bankAccountBlock(state({}))).toEqual({ bankAccount: { country: 'NG', bankCode: '058', accountNumber: '0123456789' } });
    const kenyan = { country: 'KE' as const, bankCode: '1', bankName: 'KCB', values: { accountNumber: '111111111' } };
    expect(bankAccountBlock(state({ selectedCountry: 'GH' as never, bankAccount: kenyan })))
      .toEqual({ bankAccount: { country: 'KE', bankCode: '1', accountNumber: '111111111' } });
  });

  it('carries the account on a multi-ID submission too', () => {
    const multi = { bankAccount: { enabled: true }, multiId: { count: 2, minPassed: 2 } } as never;
    expect(bankAccountBlock(state({ config: multi, multiIdSlots: [{ idType: 'bvn' }, { idType: 'nin' }] as never })))
      .toEqual({ bankAccount: { country: 'NG', bankCode: '058', accountNumber: '0123456789' } });
  });

  it('carries nothing when the step was skipped, the flow has none, or the country is no longer offered', () => {
    expect(bankAccountBlock(state({ bankAccount: null }))).toEqual({});
    expect(bankAccountBlock(state({ config: {} as never }))).toEqual({});
    expect(bankAccountBlock(state({ config: { bankAccount: { enabled: true, countries: ['ZA'] } } as never }))).toEqual({});
  });

  it('lands a refusal about the account back on the step', () => {
    const order = buildStepOrder({ ...options, hasBankAccount: true });
    for (const code of ['bank_account_required', 'invalid_bank_account', 'bank_account_country_mismatch', 'unknown_bank']) {
      expect(recoveryStepFor(code, order)).toBe('bank-account');
    }
  });
});

describe('a business flow', () => {
  it('asks for the company account in the company section, after the paperwork', () => {
    const order = buildStepOrder({ ...options, isBusiness: true, hasBankAccount: true, business: { country: 'NG' } as never });
    expect(order.indexOf('bank-account')).toBeGreaterThan(order.indexOf('business-details'));
    expect(order.indexOf('bank-account')).toBeLessThan(order.indexOf('questionnaire'));
  });

  it("checks the account in the registry's country, not the applicant's ID country", () => {
    const state = {
      config: { subjectType: 'business', business: { country: 'KE' }, bankAccount: { enabled: true } },
      business: { country: 'ZA' },
      selectedCountry: 'NG',
    } as unknown as VerificationState;
    expect(bankAccountCountryOf(state)).toBe('ZA');
    expect(bankAccountCountryOf({ ...state, business: {} } as unknown as VerificationState)).toBe('KE');
  });
});
