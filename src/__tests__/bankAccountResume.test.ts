import { progressFromState, restoreAttemptProgress } from '../store/session';
import { createVerificationStore } from '../store/verificationStore';
import { bankAccountBlock } from '../store/bank-account-submission';
import { restoredBankAccount } from '../lib/bankAccountResume';
import type { BankAccountEntry, WorkflowBankAccountConfig } from '../config/bankAccount';
import type { ResolvedVerificationConfig } from '../types/config';

// A run whose workflow asks for a bank account was closed after the step and
// continued from a later one: the entry was never saved with progress, so the
// submission carried no bank account and the verification had no bank result
// (2026-12-01). It now rides progress and comes back on resume.

const BLOCK: WorkflowBankAccountConfig = { enabled: true, countries: ['NG', 'ZA'] };

const ENTRY: BankAccountEntry = {
  country: 'ZA',
  bankCode: '470010',
  bankName: 'Capitec Bank',
  values: { accountNumber: '1234 5678 90', accountType: 'savings', idNumber: '9001015009087' },
};

function makeStore(extra: Partial<ResolvedVerificationConfig> = {}) {
  return createVerificationStore({
    apiKey: 'pk_test_x',
    country: 'NG',
    metadata: {},
    ...extra,
  } as unknown as ResolvedVerificationConfig);
}

/** Save from one flow, send through the server as JSON, restore on a fresh flow. */
function resume(step: string, entry: BankAccountEntry | null, config: Partial<ResolvedVerificationConfig>) {
  const before = makeStore({ bankAccount: BLOCK });
  before.setState({ currentStep: step as never, bankAccount: entry });
  const progress = JSON.parse(JSON.stringify(progressFromState(before.getState())));
  const after = makeStore(config);
  restoreAttemptProgress(after, progress);
  return after.getState();
}

// The store wires a debounced progress watcher; fake timers keep its timeout
// from holding jest open after the assertions are done.
jest.useFakeTimers();

describe('the bank account across a resumed session', () => {
  it('is saved with progress with exactly what the submission needs', () => {
    const store = makeStore({ bankAccount: BLOCK });
    store.setState({ currentStep: 'questionnaire', bankAccount: ENTRY });
    expect((progressFromState(store.getState())['data'] as Record<string, unknown>)['bankAccount']).toEqual({
      country: 'ZA',
      bankCode: '470010',
      bankName: 'Capitec Bank',
      values: { accountNumber: '1234 5678 90', accountType: 'savings', idNumber: '9001015009087' },
    });
    store.setState({ bankAccount: null });
    expect((progressFromState(store.getState())['data'] as Record<string, unknown>)['bankAccount']).toBeUndefined();
  });

  it('comes back on resume, and the submission carries it', () => {
    const s = resume('questionnaire', ENTRY, { bankAccount: BLOCK });
    expect(s.bankAccount).toEqual(ENTRY);
    expect(s.currentStep).toBe('questionnaire');
    expect(bankAccountBlock(s)).toEqual({
      bankAccount: {
        country: 'ZA',
        bankCode: '470010',
        accountNumber: '1234567890',
        accountType: 'savings',
        idNumber: '9001015009087',
      },
    });
  });

  it('restores nothing from a malformed or old snapshot, and never throws', () => {
    for (const bad of [
      'NG-0123456789',
      42,
      [],
      { country: 'NG' },
      { country: 'NG', bankCode: '', bankName: 'X', values: { accountNumber: '0123456789' } },
      { country: 'NG', bankCode: '058', bankName: 'GTBank', values: { accountNumber: 123 } },
      { country: 'NG', bankCode: '058', bankName: 'GTBank', values: { accountNumber: 'abc' } },
      { country: 'NG', bankCode: '058', bankName: 'GTBank', values: {} },
      { country: 'NG', bankCode: '058', bankName: 'GTBank', values: { accountNumber: '0123456789', idNumber: '' } },
      { country: 'XX', bankCode: '058', bankName: 'GTBank', values: { accountNumber: '0123456789' } },
    ]) {
      const store = makeStore({ bankAccount: BLOCK });
      restoreAttemptProgress(store, { step: 'id-type', data: { bankAccount: bad } });
      expect(store.getState().bankAccount).toBeNull();
      expect(store.getState().currentStep).toBe('id-type');
    }
  });

  it('is dropped when the step no longer offers its country, or is off', () => {
    expect(resume('id-type', ENTRY, { bankAccount: { enabled: true, countries: ['NG', 'KE'] } }).bankAccount).toBeNull();
    expect(resume('id-type', ENTRY, { bankAccount: { enabled: false } }).bankAccount).toBeNull();
    expect(resume('id-type', ENTRY, {}).bankAccount).toBeNull();
  });

  it('sends a person past the step back to it when the saved entry cannot be restored, so the step asks again', () => {
    const narrowed: WorkflowBankAccountConfig = { enabled: true, countries: ['NG'] };
    expect(resume('questionnaire', ENTRY, { bankAccount: narrowed }).currentStep).toBe('bank-account');
    // Before the step there is nothing to redo: it asks when they get there.
    expect(resume('id-type', ENTRY, { bankAccount: narrowed }).currentStep).toBe('id-type');
    // The step is off now: nothing to ask.
    expect(resume('questionnaire', ENTRY, { bankAccount: { enabled: false } }).currentStep).toBe('questionnaire');
  });

  it('leaves a skipped optional step skipped: nothing was saved, so nothing is asked again', () => {
    const s = resume('questionnaire', null, { bankAccount: { enabled: true, required: false } });
    expect(s.bankAccount).toBeNull();
    expect(s.currentStep).toBe('questionnaire');
  });

  it('checks the restored values as the step does, keeping only the fields it knows', () => {
    const ng = { country: 'NG', bankCode: '058', bankName: 'GTBank', values: { accountNumber: '0123-456 789' } };
    expect(restoredBankAccount(ng, BLOCK)).toEqual(ng);
    expect(restoredBankAccount({ ...ng, values: { accountNumber: '0123456789', note: 'x' } }, BLOCK)).toEqual({
      ...ng,
      values: { accountNumber: '0123456789' },
    });
    expect(restoredBankAccount({ ...ng, values: { accountNumber: '0123456789', accountType: '  ' } }, BLOCK)).toBeNull();
  });
});
