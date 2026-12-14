import { readFileSync } from 'fs';
import { join } from 'path';

import {
  REGISTER_GAP_FALLBACK_FIELDS,
  businessCheckContinues,
  detailsRequirementsForCheck,
  isManualEntry,
} from '../config/businessRegisterGap';
import { companyInfoFieldModes } from '../config/business';
import { businessDetailsValid, checkPanelVisible } from '../config/businessDetailsValidity';
import { createVerificationStore } from '../store/verificationStore';
import { EMPTY_BUSINESS_CHECK, type BusinessState } from '../store/state';
import { BUSINESS_FIXED_TEXTS } from '../i18n/fixed/business';
import { BUSINESS_TEXTS } from '../i18n/defaults/business';
import type { WorkflowBusinessConfig } from '../types/business';
import type { ResolvedVerificationConfig } from '../types/config';

// ─── "Not in the registry?": the company typed in by choice ──────────────────
//
// The card under the search opens the full details form at once (no number
// entry screen). The check settles as `manual`: the registration number,
// registered name, address, incorporation date and company type are required,
// Continue goes on without asking the register, and going back to the search
// clears it all, the test-result pin included. The same cases run in the web
// (lib/business-manual-entry.test.ts) and Flutter
// (test/business_manual_entry_test.dart) SDKs.

jest.useFakeTimers();

const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');
const MANUAL = { status: 'manual' as const, registerGapRequiredFields: null };

function businessStore(environment?: string) {
  const store = createVerificationStore({
    apiKey: 'pk_test_x',
    country: 'NG',
    metadata: {},
    subjectType: 'business',
    business: { country: 'SC' },
  } as unknown as ResolvedVerificationConfig);
  const businessSelect = jest.fn(async () => ({ checked: true, found: true, charged: true }));
  store.setState((s) => ({
    api: { ...s.api, businessSelect },
    sessionId: 'hs_1',
    serverConfig: { ...s.serverConfig, environment } as never,
  }));
  return { store, businessSelect };
}

describe('the typed-in form', () => {
  const workflow = {
    country: 'SC',
    companyInfo: { address: 'optional', dateOfIncorporation: 'off', companyType: 'off', email: 'off' },
  } as unknown as WorkflowBusinessConfig;
  const base = { modes: companyInfoFieldModes(workflow), nameRequired: false };
  const filled = {
    product: 'company',
    registrationNumber: '123456',
    registrationName: 'Acme Holdings',
    contactEmail: '',
    address: '1 Main Street',
    email: '',
    phone: '',
    website: '',
    dateOfIncorporation: '2020-01-01',
    taxId: '',
    vatNumber: '',
    companyType: 'Private company',
    natureOfBusiness: '',
  } as BusinessState;
  const valid = (business: BusinessState, numberValid = true): boolean => {
    const req = detailsRequirementsForCheck(base, MANUAL);
    return businessDetailsValid({
      phase: 'details',
      business,
      modes: req.modes,
      product: 'company',
      numberValid,
      nameRequired: req.nameRequired,
      showContactEmail: false,
    });
  };

  it('requires the fallback fields, whatever the workflow set for them', () => {
    expect(REGISTER_GAP_FALLBACK_FIELDS).toEqual(['registrationName', 'address', 'dateOfIncorporation', 'companyType']);
    const req = detailsRequirementsForCheck(base, MANUAL);
    expect(req.nameRequired).toBe(true);
    expect(req.modes.address).toBe('required');
    expect(req.modes.dateOfIncorporation).toBe('required');
    expect(req.modes.companyType).toBe('required');
    expect(req.modes.email).toBe('off');
  });

  it('holds Continue until each is filled, the registration number too', () => {
    expect(valid(filled)).toBe(true);
    expect(valid(filled, false)).toBe(false);
    for (const field of ['registrationName', 'address', 'dateOfIncorporation', 'companyType'] as const) {
      expect(valid({ ...filled, [field]: ' ' })).toBe(false);
    }
  });

  it('continues and shows no "could not find" note', () => {
    expect(isManualEntry('manual')).toBe(true);
    expect(isManualEntry('register_gap')).toBe(false);
    expect(businessCheckContinues('manual')).toBe(true);
    expect(checkPanelVisible('manual')).toBe(false);
  });
});

describe('typing the company in, in the store', () => {
  it('pins not found outside production and never asks the register on Continue', async () => {
    const { store, businessSelect } = businessStore();
    store.getState().setBusinessManualEntry(true);
    expect(store.getState().business.sandboxOutcome).toBe('not_found');
    // Typing the number does not undo the choice.
    store.getState().setBusinessField('registrationNumber', '123456');
    store.getState().setBusinessField('country', 'KE');
    expect(store.getState().businessCheck.status).toBe('manual');
    await expect(store.getState().checkBusiness()).resolves.toEqual({ canContinue: true, company: null });
    expect(businessSelect).not.toHaveBeenCalled();
  });

  it('keeps a test result already picked, and pins nothing in production', () => {
    const picked = businessStore();
    picked.store.getState().setBusinessField('sandboxOutcome', 'verified');
    picked.store.getState().setBusinessManualEntry(true);
    expect(picked.store.getState().business.sandboxOutcome).toBe('verified');

    const live = businessStore('PRODUCTION');
    live.store.getState().setBusinessManualEntry(true);
    expect(live.store.getState().business.sandboxOutcome).toBe('');
  });

  it('back to the search clears the choice, the pin and the company typed in', async () => {
    const { store, businessSelect } = businessStore();
    store.getState().setBusinessManualEntry(true);
    store.getState().setBusinessField('registrationNumber', '123456');
    store.getState().setBusinessField('registrationName', 'Acme Holdings');
    store.getState().setBusinessField('address', '1 Main Street');
    store.getState().setBusinessManualEntry(false);
    const s = store.getState();
    expect(s.businessCheck).toEqual(EMPTY_BUSINESS_CHECK);
    expect(s.business.sandboxOutcome).toBe('');
    expect(s.business.registrationNumber).toBe('');
    expect(s.business.registrationName).toBe('');
    // A company picked next is checked again.
    store.getState().setBusinessField('registrationNumber', '654321');
    await store.getState().checkBusiness();
    expect(businessSelect).toHaveBeenCalledTimes(1);
  });
});

describe('the business step', () => {
  it('opens the full form from the card under the search, never number entry', () => {
    const search = read('screens/BusinessSearch.tsx');
    expect(search).toContain('<BusinessNotListedCard onPress={onManualEntry} />');
    expect(search).not.toContain('business.search.manualEntry');
    const step = read('screens/BusinessDetailsStep.tsx');
    expect(step).toContain("const phase = manual ? 'details' : stepPhase;");
    expect(step).toContain('onManualEntry={() => chooseManualEntry(true)}');
    expect(step).toMatch(/phase === 'details' && manual \? <BusinessSearchInsteadLink onPress=\{\(\) => chooseManualEntry\(false\)\}/);
    expect(read('config/businessSearch.ts')).not.toContain('manualEntry');
    expect(read('screens/BusinessNumberEntry.tsx')).not.toContain('onSearchInstead');
  });

  it('draws the card as one button, at no corner rounder than the workflow radius', () => {
    const card = read('screens/BusinessNotListed.tsx');
    expect(card).toContain("t('business.search.notListedTitle')");
    expect(card).toContain("t('business.search.notListedBody')");
    expect(card).toContain('accessibilityLabel={`${title} ${body}`}');
    expect(card).toContain('<SheetCard>');
    expect(card).not.toMatch(/borderRadius/);
  });

  it('reads its texts in English', () => {
    expect(BUSINESS_TEXTS['business.search.notListedTitle']).toBe('Not in the registry?');
    expect(BUSINESS_TEXTS['business.search.notListedBody']).toBe('Enter the details yourself.');
    expect(BUSINESS_TEXTS['business.search.manualEntry']).toBeUndefined();
    expect(BUSINESS_FIXED_TEXTS['business.search.placeholder']).toBe('Search by business name or registration number');
  });
});
