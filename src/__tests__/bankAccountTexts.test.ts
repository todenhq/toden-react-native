import { buildConsentModel } from '../screens/consent/model';
import { bankAccountSelectHint, validateBankAccount, type BankAccountField } from '../config/bankAccount';
import { CUSTOMISABLE_KEYS } from '../i18n/customisable';
import type { VerificationConfig } from '../types/config';

// ---------------------------------------------------------------------------
// The bank account step's own copy is the catalogue's `bankAccount` group, as
// on web, a person's and a business's apart. None of it is customisable: the
// editor's list stays at its 300 cap (user decision 2026-11-29).
// ---------------------------------------------------------------------------

const base = { apiKey: 'pk_test_x', country: 'NG', bankAccount: { enabled: true } } as VerificationConfig;

describe('bank account texts', () => {
  it('reads the consent row for a person and a business apart', () => {
    expect(buildConsentModel(base).steps.map((s) => s.label)).toContain('Confirm your bank account');
    const business = { ...base, subjectType: 'business' } as VerificationConfig;
    expect(buildConsentModel(business).steps.map((s) => s.label)).toContain("Confirm the business's bank account");
  });

  it('none of its texts is customisable', () => {
    for (const key of ['bankAccount.title', 'bankAccount.bankLabel', 'welcome.process.bankAccount', 'bankAccount.error.load', 'bankAccount.bank.placeholder', 'bankAccount.sandbox']) {
      expect(CUSTOMISABLE_KEYS.has(key)).toBe(false);
    }
  });

  it('words the field problems from the catalogue, as they always read', () => {
    const accountType: BankAccountField = { key: 'accountType', label: 'Account type', kind: 'select', options: [{ value: 'cheque', label: 'Cheque' }] };
    const kenya: BankAccountField = { key: 'accountNumber', label: 'Account number', kind: 'digits', minLength: 5, maxLength: 20 };
    expect(bankAccountSelectHint(accountType)).toBe('Choose the account type');
    expect(validateBankAccount([accountType, kenya], { values: { accountNumber: '12' } })).toEqual({
      bank: 'Choose your bank.',
      accountType: 'Choose the account type.',
      accountNumber: 'Enter the account number: 5 to 20 digits.',
    });
  });
});
