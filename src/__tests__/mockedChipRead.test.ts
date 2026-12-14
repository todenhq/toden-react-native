// The mocked chip read (2026-12-12): in Sandbox, and in Development with a
// test result picked, the chip step's Continue plays a successful read without
// the reader, and the submission asks Core for a simulated chip read. Elsewhere
// the real reader runs as before.
import { readFileSync } from 'fs';
import { join } from 'path';

import { createVerificationStore } from '../store/verificationStore';
import { buildVerifyRequest } from '../store/submit';
import { buildApplicantVerifyRequest } from '../store/submitApplicant';
import { chipReadMocked, simulatedChipField } from '../lib/testResult';
import { playMockedChipRead } from '../lib/mockedChipRead';
import type { ResolvedVerificationConfig } from '../types/config';
import type { ServerConfigState } from '../store/serverConfig';
import type { EmrtdReadResult } from '../emrtd';

(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const reader = { readPassportChip: jest.fn(), cancelChipRead: jest.fn() };
jest.mock('../emrtd', () => ({ ...jest.requireActual('../emrtd'), ...reader }));
const nfcChallenge = jest.fn();
jest.mock('../services/api', () => {
  const actual = jest.requireActual('../services/api');
  return { ...actual, createVerificationApi: () => ({ nfcChallenge }) };
});

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');
const FEATURES = { documentVerification: true, livenessCheck: false, govDbCheck: true };

function serverConfig(over: Partial<ServerConfigState>): ServerConfigState {
  return {
    status: 'ready',
    idTypes: [{ country: 'NG', idType: 'passport', features: FEATURES, supportsNfc: true }],
    fatal: false,
    ...over,
  } as unknown as ServerConfigState;
}

const config = () =>
  ({ apiKey: 'pk_test_x', country: 'NG', enableSelfie: false, metadata: {}, nfc: { enabled: true } }) as unknown as ResolvedVerificationConfig;

const SANDBOX = serverConfig({ environment: 'SANDBOX' });
const DEV_PICKER = serverConfig({ environment: 'DEVELOPMENT', testResultPicker: true });
const PRODUCTION = serverConfig({ environment: 'PRODUCTION' });

describe('chipReadMocked', () => {
  it('always mocks in Sandbox, picker or not, pick or not', () => {
    expect(chipReadMocked({ environment: 'SANDBOX' }, null)).toBe(true);
    expect(chipReadMocked({ environment: 'SANDBOX', testResultPicker: true }, 'declined')).toBe(true);
  });

  it('mocks in Development only for an Approved, In review or Declined pick that is sent', () => {
    for (const pick of ['approved', 'review', 'declined'] as const) {
      expect(chipReadMocked({ environment: 'DEVELOPMENT', testResultPicker: true }, pick)).toBe(true);
    }
    // Real result, and a pick left over while Core no longer offers the picker.
    expect(chipReadMocked({ environment: 'DEVELOPMENT', testResultPicker: true }, null)).toBe(false);
    expect(chipReadMocked({ environment: 'DEVELOPMENT' }, 'approved')).toBe(false);
  });

  it('never mocks in Production, or before Core said the environment', () => {
    expect(chipReadMocked({ environment: 'PRODUCTION', testResultPicker: true }, 'approved')).toBe(false);
    expect(chipReadMocked({}, 'approved')).toBe(false);
    expect(chipReadMocked(null, null)).toBe(false);
  });
});

describe('Continue on the mocked chip step', () => {
  beforeEach(() => jest.clearAllMocks());

  it('never touches the reader or the challenge, and records a successful read', async () => {
    const store = createVerificationStore(config(), SANDBOX);
    const haptic = jest.fn();
    const waited: number[] = [];
    const shown = await playMockedChipRead(store, 600, {
      haptic,
      wait: async (ms) => { waited.push(ms); },
      stillHere: () => true,
    });
    expect(shown).toBe(true);
    expect(haptic).toHaveBeenCalledTimes(1);
    expect(waited).toEqual([600]);
    expect(store.getState().chipSimulated).toBe(true);
    expect(store.getState().chipData).toBeNull();
    expect(reader.readPassportChip).not.toHaveBeenCalled();
    expect(nfcChallenge).not.toHaveBeenCalled();
  });

  it('records nothing when the step was left before it finished', async () => {
    const store = createVerificationStore(config(), SANDBOX);
    const shown = await playMockedChipRead(store, 600, { haptic: () => undefined, wait: async () => undefined, stillHere: () => false });
    expect(shown).toBe(false);
    expect(store.getState().chipSimulated).toBe(false);
  });

  it('is the screen the chip step shows only where the read is mocked', () => {
    const step = read('screens/NfcStep.tsx');
    expect(step).toMatch(/const mocked = useFlowState\(\(s\) => chipReadMocked\(s\.serverConfig, s\.testOutcome\)\);\s*return mocked \? <MockedChipRead \/> : <ChipReadStep \/>;/);
    // The real step still reads the chip, with its challenge, as before.
    expect(step).toMatch(/function ChipReadStep\(\)[\s\S]*api\.nfcChallenge\(\)[\s\S]*await readPassportChip\(/);
  });

  it('draws the usual intro with the photo page ticked, the full ring, then the success panel', () => {
    const screen = read('screens/nfc/MockedChipRead.tsx');
    // No reader, permission, availability check, challenge or photo-page scan.
    expect(screen).not.toMatch(/from '[^']*emrtd[^']*'/);
    expect(screen).not.toMatch(/readPassportChip|nfcChallenge|useNfcAvailability|cancelChipRead|NfcMrzPrompt/);
    expect(screen).toMatch(/<NfcIntro passport=\{isPassportId\(idKey\)\} needsCode=\{false\}/);
    expect(screen).toMatch(/<NfcReadRing stage="done" \/>/);
    expect(screen).toMatch(/playMockedChipRead\(store, CAPTURED_TICK_MS,[\s\S]*haptic: successHaptic/);
    expect(screen).toMatch(/<NfcSuccessPanel[\s\S]*result=\{null\}[\s\S]*onContinue=\{\(\) => store\.getState\(\)\.nextStep\(\)\}/);
  });
});

describe('the submission after a mocked read', () => {
  function mockedStore(server: ServerConfigState, pick: 'approved' | 'review' | 'declined' | null = null) {
    const store = createVerificationStore(config(), server);
    store.getState().setTestOutcome(pick);
    store.getState().setChipSimulated();
    return store;
  }

  it('asks Core for a simulated chip read in Sandbox, with no chip data', () => {
    const request = buildVerifyRequest(mockedStore(SANDBOX).getState(), undefined);
    expect(request.chip).toEqual({ simulated: true });
    expect(request.nfc).toBeUndefined();
  });

  it('asks for it in Development beside the pick', () => {
    const request = buildVerifyRequest(mockedStore(DEV_PICKER, 'review').getState(), undefined);
    expect(request).toMatchObject({ chip: { simulated: true }, testOutcome: 'review' });
  });

  it('never asks for it in Development with Real result, or in Production', () => {
    expect('chip' in buildVerifyRequest(mockedStore(DEV_PICKER, null).getState(), undefined)).toBe(false);
    expect('chip' in buildVerifyRequest(mockedStore(PRODUCTION, 'approved').getState(), undefined)).toBe(false);
  });

  it('never asks for it without a mocked read, and a real read wins', () => {
    expect('chip' in buildVerifyRequest(createVerificationStore(config(), SANDBOX).getState(), undefined)).toBe(false);
    const store = mockedStore(SANDBOX);
    store.getState().setChipData({ dg1: 'ZGcx', chipAuth: 'pace' } as unknown as EmrtdReadResult);
    const request = buildVerifyRequest(store.getState(), undefined);
    expect(request.nfc).toMatchObject({ dg1: 'ZGcx' });
    expect('chip' in request).toBe(false);
  });

  it("reaches a business application's applicant verification too", () => {
    expect(buildApplicantVerifyRequest(mockedStore(SANDBOX).getState(), 'kp_1', undefined).chip).toEqual({ simulated: true });
  });

  it('is shaped by one pure rule', () => {
    const base = { serverConfig: SANDBOX, testOutcome: null, chipSimulated: true, chipData: null };
    expect(simulatedChipField(base)).toEqual({ chip: { simulated: true } });
    expect(simulatedChipField({ ...base, chipSimulated: false })).toEqual({});
    expect(simulatedChipField({ ...base, serverConfig: PRODUCTION })).toEqual({});
  });

  it('is forgotten when another ID is picked', () => {
    const store = mockedStore(SANDBOX);
    store.getState().setIdType('bvn' as never);
    expect(store.getState().chipSimulated).toBe(false);
  });
});
