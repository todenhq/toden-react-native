// A multi-ID run resumed after the app closed keeps its committed IDs
// (2026-12-01): RN never saved them, so a run resumed at the selfie submitted
// an empty ID type and Core refused it. Web already saved and restored them.
import { createVerificationStore } from '../store/verificationStore';
import { buildVerifyRequest } from '../store/submit';
import { mergeWorkflowConfig } from '../config/workflowMerge';
import { progressFromState, restoreAttemptProgress } from '../store/session';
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

describe('a multi-ID run resumed after the app closed', () => {
  it('keeps both IDs and submits them', () => {
    const first = createVerificationStore(config(), READY);
    first.getState().setCountry('NG');
    captureNumber(first, 'bvn');
    capturePhoto(first, 'pvc');
    const saved = JSON.parse(JSON.stringify(progressFromState(first.getState())));

    const resumed = createVerificationStore(config(), READY);
    restoreAttemptProgress(resumed, { ...saved, step: 'liveness' });
    const s = resumed.getState();
    expect(s.multiIdSlots.map((slot) => slot.idType)).toEqual(['bvn', 'pvc']);
    expect(s.multiIdSlots[1]?.documentFront).toBe('med_pvc');
    expect(s.multiIdSlotIndex).toBe(2);
    const request = buildVerifyRequest(s, undefined);
    expect(request.idType).toBe('bvn');
    expect(request.idChecks?.map((check) => check.idType)).toEqual(['bvn', 'pvc']);
  });

  it('drops saved slots that no longer read as slots', () => {
    const resumed = createVerificationStore(config(), READY);
    restoreAttemptProgress(resumed, { step: 'liveness', data: { multiIdSlots: [{ nope: 1 }, 'x'], multiIdSlotIndex: 2 } } as never);
    expect(resumed.getState().multiIdSlots).toEqual([]);
    expect(resumed.getState().multiIdSlotIndex).toBe(0);
  });
});
