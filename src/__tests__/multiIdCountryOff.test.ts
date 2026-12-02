// A country entry's `multiId: false` runs an ordinary single-ID verification
// there; absent or true follows the workflow's multiId block. Switching between
// such countries before any ID is committed must flip the run cleanly, and a
// part-walked multi-ID run must not follow the applicant into a single-ID
// country. Mirrors the web SDK's lib/multi-id-country-off.test.ts.
import { createVerificationStore } from '../store/verificationStore';
import { buildVerifyRequest } from '../store/submit';
import { mergeWorkflowConfig } from '../config/workflowMerge';
import { multiIdConfigFrom, multiIdPlan } from '../lib/multi-id';
import type { IdType, ResolvedVerificationConfig } from '../types/config';
import type { ServerConfigState } from '../store/serverConfig';

jest.useFakeTimers();
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

jest.mock('../services/api', () => {
  const actual = jest.requireActual('../services/api');
  return { ...actual, createVerificationApi: () => ({}) };
});

const FEATURES = { documentVerification: true, livenessCheck: false, govDbCheck: true };
const ROWS = [
  { country: 'NG', idType: 'bvn' },
  { country: 'NG', idType: 'pvc' },
  { country: 'GH', idType: 'ghana-card' },
  { country: 'GH', idType: 'passport' },
  { country: 'KE', idType: 'national-id' },
  { country: 'KE', idType: 'passport' },
];
const READY = {
  status: 'ready',
  idTypes: ROWS.map((row) => ({ ...row, features: FEATURES })),
  fatal: false,
} as unknown as ServerConfigState;

const COUNTRIES = [
  { country: 'NG' },
  { country: 'GH', multiId: false },
  { country: 'KE', multiId: true },
];
const FLOW = { multiId: { count: 2, minPassed: 2 }, countries: COUNTRIES };

const config = () =>
  ({
    apiKey: 'pk_test_x',
    country: 'NG',
    consentStep: false,
    enableSelfie: false,
    bankAccount: { enabled: true },
    metadata: {},
    ...FLOW,
  }) as unknown as ResolvedVerificationConfig;

type Store = ReturnType<typeof createVerificationStore>;

const planOf = (store: Store) => {
  const s = store.getState();
  return multiIdPlan(
    { ...s.config, country: s.selectedCountry ?? s.config.country },
    { multiIdSlotIndex: s.multiIdSlotIndex, multiIdSlots: s.multiIdSlots, multiIdHeldSlots: s.multiIdHeldSlots },
    ROWS,
  );
};

function captureNumber(store: Store, idType: string) {
  store.setState({ selectedIdType: idType as IdType, idNumber: '22222222222', currentStep: 'id-input' });
  store.getState().nextStep();
}

function capturePhoto(store: Store, idType: string) {
  store.setState({
    selectedIdType: idType as IdType,
    currentStep: 'document-capture',
    mediaIds: { ...store.getState().mediaIds, documentFront: `med_${idType}` },
  });
  store.getState().nextStep();
}

describe("a country's multiId switch", () => {
  it('survives the workflow merge on the country entry', () => {
    const merged = mergeWorkflowConfig(FLOW, {}) as { countries?: Array<{ country: string; multiId?: boolean }> };
    expect(merged.countries?.find((c) => c.country === 'GH')?.multiId).toBe(false);
    expect(merged.countries?.find((c) => c.country === 'KE')?.multiId).toBe(true);
  });

  it('turns the plan off in a country that switched it off', () => {
    expect(multiIdConfigFrom({ ...FLOW, country: 'GH' })).toBeNull();
    expect(multiIdPlan({ ...FLOW, country: 'GH' }, { multiIdSlotIndex: 0, multiIdSlots: [] }, ROWS)).toBeNull();
  });

  it('keeps the plan in a country that is on or says nothing', () => {
    const fresh = { multiIdSlotIndex: 0, multiIdSlots: [] };
    expect(multiIdPlan({ ...FLOW, country: 'NG' }, fresh, ROWS)).toMatchObject({ count: 2, safeOptions: ['bvn', 'pvc'] });
    expect(multiIdPlan({ ...FLOW, country: 'KE' }, fresh, ROWS)).toMatchObject({ count: 2 });
  });

  it('leaves a flow without a countries list to the block alone', () => {
    expect(multiIdPlan({ multiId: FLOW.multiId, country: 'NG' }, { multiIdSlotIndex: 0, multiIdSlots: [] }, ROWS)).not.toBeNull();
  });
});

describe('switching country between a multi-ID and a single-ID country', () => {
  it('flips the plan off and on with nothing committed', () => {
    const store = createVerificationStore(config(), READY);
    store.getState().setCountry('NG');
    expect(planOf(store)).not.toBeNull();
    store.getState().setCountry('GH');
    expect(planOf(store)).toBeNull();
    store.getState().setCountry('KE');
    expect(planOf(store)).toMatchObject({ index: 0, picked: [] });
  });

  it('walks one ID and no idChecks in the single-ID country', () => {
    const store = createVerificationStore(config(), READY);
    store.getState().setCountry('GH');
    capturePhoto(store, 'ghana-card');
    const s = store.getState();
    expect(s.multiIdSlots).toEqual([]);
    expect(s.currentStep).toBe('bank-account');
    const request = buildVerifyRequest(s, undefined);
    expect(request.idType).toBe('ghana-card');
    expect(request.idChecks).toBeUndefined();
  });

  it('clears a part-walked run on the way to a single-ID country', () => {
    const store = createVerificationStore(config(), READY);
    store.getState().setCountry('NG');
    captureNumber(store, 'bvn');
    expect(store.getState().multiIdSlots.map((slot) => slot.idType)).toEqual(['bvn']);
    expect(store.getState().currentStep).toBe('id-type');
    store.getState().setCountry('GH');
    const s = store.getState();
    expect(s.multiIdSlots).toEqual([]);
    expect(s.multiIdHeldSlots).toEqual([]);
    expect(s.multiIdSlotIndex).toBe(0);
    expect(s.idNumber).toBeNull();
    expect(planOf(store)).toBeNull();
  });

  it('never sends idChecks from a single-ID country, whatever slots were left', () => {
    const store = createVerificationStore(config(), READY);
    store.setState({
      selectedCountry: 'GH',
      selectedIdType: 'ghana-card' as IdType,
      multiIdSlots: [{ idType: 'bvn' as IdType }, { idType: 'pvc' as IdType }],
    } as never);
    expect(buildVerifyRequest(store.getState(), undefined).idChecks).toBeUndefined();
  });
});
