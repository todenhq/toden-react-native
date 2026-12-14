import {
  REGISTER_GAP_FALLBACK_FIELDS,
  businessCheckContinues,
  detailsRequirementsForCheck,
  registerGapRequiredFields,
} from '../config/businessRegisterGap';
import { companyInfoFieldModes } from '../config/business';
import { businessDetailsValid } from '../config/businessDetailsValidity';
import { buildStepOrder } from '../config/stepOrder';
import { businessSubmission, stepOrderOptions } from '../store/derive';
import { createVerificationStore } from '../store/verificationStore';
import { EMPTY_BUSINESS_CHECK, type BusinessState } from '../store/state';
import type { BusinessSelectResponse } from '../services/api';
import type { WorkflowBusinessConfig } from '../types/business';
import type { ResolvedVerificationConfig } from '../types/config';

// ─── A company the register cannot find ──────────────────────────────────────
//
// A KYB `found: false` answer carries the company details to type in instead,
// and the flow continues: the details screen shows and requires each of them,
// and the documents step stays the workflow's own. Without that block
// `found: false` still stops the flow. The same cases run in the web
// (lib/business-register-gap.test.ts) and Flutter
// (test/business_register_gap_test.dart) SDKs.

jest.useFakeTimers();

const REQUIRED = ['registrationName', 'address', 'dateOfIncorporation', 'companyType'];
const NOT_FOUND: BusinessSelectResponse = { checked: true, found: false, charged: false };
const GAP: BusinessSelectResponse = { ...NOT_FOUND, registerGap: { requiredFields: REQUIRED } };

describe('registerGapRequiredFields', () => {
  it('reads the fields the server asks for', () => {
    expect(registerGapRequiredFields(GAP)).toEqual(REQUIRED);
    expect(registerGapRequiredFields({ registerGap: { requiredFields: ['taxId', 'taxId', 'website'] } })).toEqual([
      'taxId',
      'website',
    ]);
  });

  it('is null without the block (an older server)', () => {
    expect(registerGapRequiredFields(NOT_FOUND)).toBeNull();
    expect(registerGapRequiredFields({ registerGap: null })).toBeNull();
    expect(registerGapRequiredFields({ registerGap: [] })).toBeNull();
  });

  it('falls back when the list is empty, missing or names nothing it can show', () => {
    for (const registerGap of [{}, { requiredFields: [] }, { requiredFields: ['shoeSize', 7] }]) {
      expect(registerGapRequiredFields({ registerGap })).toEqual(REGISTER_GAP_FALLBACK_FIELDS);
    }
    expect(registerGapRequiredFields({ registerGap: { requiredFields: ['shoeSize', 'phone'] } })).toEqual(['phone']);
  });
});

describe('businessCheckContinues', () => {
  it('blocks only on not_found', () => {
    expect(businessCheckContinues('not_found')).toBe(false);
    for (const status of ['register_gap', 'found', 'skipped', 'limit_reached', 'unavailable'] as const) {
      expect(businessCheckContinues(status)).toBe(true);
    }
  });
});

describe('the details screen after a register gap', () => {
  // The workflow had the address optional, the date and the company type off,
  // and the registered name not required.
  const workflow = {
    country: 'SC',
    companyInfo: { address: 'optional', dateOfIncorporation: 'off', companyType: 'off', email: 'off' },
  } as unknown as WorkflowBusinessConfig;
  const base = { modes: companyInfoFieldModes(workflow), nameRequired: false };
  const gap = { status: 'register_gap' as const, registerGapRequiredFields: REQUIRED as never };
  const filled: BusinessState = {
    country: 'SC',
    product: 'company',
    subdivisionCode: '',
    regionNotListed: false,
    sandboxOutcome: '',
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
  };
  const valid = (business: BusinessState, req = detailsRequirementsForCheck(base, gap)): boolean =>
    businessDetailsValid({
      phase: 'details',
      business,
      modes: req.modes,
      product: 'company',
      numberValid: true,
      nameRequired: req.nameRequired,
      showContactEmail: false,
    });

  it('shows and requires every field asked for, even ones the workflow had off', () => {
    const req = detailsRequirementsForCheck(base, gap);
    expect(req.nameRequired).toBe(true);
    expect(req.modes.address).toBe('required');
    expect(req.modes.dateOfIncorporation).toBe('required');
    expect(req.modes.companyType).toBe('required');
    // Everything else keeps the workflow's own mode.
    expect(req.modes.email).toBe('off');
    expect(req.modes.website).toBe('optional');
  });

  it('holds Continue until each one is filled', () => {
    expect(valid(filled)).toBe(true);
    for (const field of ['registrationName', 'address', 'dateOfIncorporation', 'companyType'] as const) {
      expect(valid({ ...filled, [field]: '  ' })).toBe(false);
    }
    // Without the gap, the workflow alone decides: the off fields are not asked.
    expect(valid({ ...filled, dateOfIncorporation: '', companyType: '', registrationName: '' }, base)).toBe(true);
  });

  it('leaves the requirements alone for every other answer', () => {
    for (const status of ['idle', 'found', 'not_found', 'skipped', 'unavailable', 'limit_reached'] as const) {
      expect(detailsRequirementsForCheck(base, { status, registerGapRequiredFields: null })).toBe(base);
    }
    expect(detailsRequirementsForCheck(base, { status: 'register_gap', registerGapRequiredFields: null })).toBe(base);
  });
});

describe('the register check in the store', () => {
  function storeAnswering(res: BusinessSelectResponse, business: Record<string, unknown> = { country: 'SC' }) {
    const store = createVerificationStore({
      apiKey: 'pk_test_x',
      country: 'NG',
      metadata: {},
      subjectType: 'business',
      business,
    } as unknown as ResolvedVerificationConfig);
    const businessSelect = jest.fn(async () => res);
    store.setState({ api: { ...store.getState().api, businessSelect }, sessionId: 'hs_1' });
    store.getState().setBusinessField('registrationNumber', '123456');
    return { store, businessSelect };
  }

  it('continues on a register gap and keeps the fields asked for', async () => {
    const { store } = storeAnswering(GAP);
    await expect(store.getState().checkBusiness()).resolves.toEqual({ canContinue: true, company: null });
    const check = store.getState().businessCheck;
    expect(check.status).toBe('register_gap');
    expect(check.registerGapRequiredFields).toEqual(REQUIRED);
    // Nothing comes from a register that has no record.
    expect(check.company).toBeNull();
    expect(check.prefilled).toEqual([]);
  });

  it('still stops on not_found without the block', async () => {
    const { store } = storeAnswering(NOT_FOUND);
    await expect(store.getState().checkBusiness()).resolves.toEqual({ canContinue: false, company: null });
    expect(store.getState().businessCheck.status).toBe('not_found');
    expect(store.getState().businessCheck.registerGapRequiredFields).toBeNull();
  });

  it('asks with the test result picked outside production, and asks again when it changes', async () => {
    const { store, businessSelect } = storeAnswering(GAP);
    store.getState().setBusinessField('sandboxOutcome', 'not_found');
    await store.getState().checkBusiness();
    expect(businessSelect).toHaveBeenLastCalledWith(expect.objectContaining({ sandboxOutcome: 'not_found' }));
    store.getState().setBusinessField('sandboxOutcome', 'verified');
    await store.getState().checkBusiness();
    expect(businessSelect).toHaveBeenCalledTimes(2);
    expect(businessSelect).toHaveBeenLastCalledWith(expect.objectContaining({ sandboxOutcome: 'verified' }));
  });

  it('reuses a remembered answer with its meaning, without asking again', async () => {
    const gap = storeAnswering(GAP);
    await gap.store.getState().checkBusiness();
    await expect(gap.store.getState().checkBusiness()).resolves.toEqual({ canContinue: true, company: null });
    expect(gap.businessSelect).toHaveBeenCalledTimes(1);
    expect(gap.store.getState().businessCheck.registerGapRequiredFields).toEqual(REQUIRED);

    const notFound = storeAnswering(NOT_FOUND);
    await notFound.store.getState().checkBusiness();
    await expect(notFound.store.getState().checkBusiness()).resolves.toEqual({ canContinue: false, company: null });
    expect(notFound.businessSelect).toHaveBeenCalledTimes(1);
  });

  it('clears the gap when the company changes', async () => {
    const { store } = storeAnswering(GAP);
    await store.getState().checkBusiness();
    store.getState().setBusinessField('registrationNumber', '654321');
    expect(store.getState().businessCheck).toEqual(EMPTY_BUSINESS_CHECK);
  });

  it('leaves the documents step to the workflow', async () => {
    const off = storeAnswering(GAP);
    await off.store.getState().checkBusiness();
    expect(buildStepOrder(stepOrderOptions(off.store.getState()))).not.toContain('business-documents');
    expect(businessSubmission(off.store.getState()).payload.documents).toBeUndefined();

    const on = storeAnswering(GAP, { country: 'SC', documents: { enabled: true, types: [{ key: 'memart' }] } });
    await on.store.getState().checkBusiness();
    expect(buildStepOrder(stepOrderOptions(on.store.getState()))).toContain('business-documents');
  });

  it('sends the details typed in', async () => {
    const { store } = storeAnswering(GAP);
    await store.getState().checkBusiness();
    store.getState().setBusinessField('registrationName', 'Acme Holdings');
    store.getState().setBusinessField('companyType', 'Private company');
    const payload = businessSubmission(store.getState()).payload;
    expect(payload.registrationName).toBe('Acme Holdings');
    expect(payload.companyType).toBe('Private company');
  });
});
