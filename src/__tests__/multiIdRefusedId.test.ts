// Two fixes on a multi-ID run, mirroring the web and Flutter SDKs:
// 1. Picking a DIFFERENT ID drops the earlier ID's photos, recordings, chip
//    read, review and number, so the new ID is never committed (or submitted)
//    with them. The same ID picked again keeps them.
// 2. A refusal naming one ID's photo (`multiId<n>Front`, `idCheckIndex`) makes
//    Go back reopen THAT ID on its camera, not only the last one.
import { createVerificationStore } from '../store/verificationStore';
import { buildVerifyRequest } from '../store/submit';
import { buildStepOrder } from '../config/stepOrder';
import { stepOrderOptions } from '../store/derive';
import { recoveryStepFor, refusedIdCheckOf, serverRefusalOf } from '../lib/submit-recovery';
import { multiIdWireSlots } from '../lib/multi-id';
import { VerificationApiError } from '../services/api';
import type { IdType, ResolvedVerificationConfig } from '../types/config';
import type { ServerConfigState } from '../store/serverConfig';
import type { EmrtdReadResult } from '../emrtd';

jest.useFakeTimers();
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

jest.mock('../services/api', () => {
  const actual = jest.requireActual('../services/api');
  return { ...actual, createVerificationApi: () => ({}) };
});

const FEATURES = { documentVerification: true, livenessCheck: false, govDbCheck: true };
const READY = {
  status: 'ready',
  idTypes: ['bvn', 'nin-slip', 'pvc'].map((idType) => ({ country: 'NG', idType, features: FEATURES })),
  fatal: false,
} as unknown as ServerConfigState;

const config = (over: Record<string, unknown> = {}) =>
  ({
    apiKey: 'pk_test_x',
    country: 'NG',
    consentStep: false,
    enableSelfie: false,
    multiId: { count: 2, minPassed: 2 },
    bankAccount: { enabled: true },
    metadata: {},
    ...over,
  }) as unknown as ResolvedVerificationConfig;

type Store = ReturnType<typeof createVerificationStore>;

const CHIP = { documentNumber: 'X0000000' } as unknown as EmrtdReadResult;

/** A photographed ID's uploads in the working capture, as the capture screen leaves them. */
function photograph(store: Store, idType: string) {
  store.getState().setIdType(idType as IdType);
  store.setState({ currentStep: 'document-capture' });
  store.getState().setMediaId('documentFront', `med_${idType}_front`);
  store.getState().setMediaId('documentBack', `med_${idType}_back`);
  store.getState().setMediaId('documentFrontVideo', `med_${idType}_front_video`);
  store.getState().setMediaId('documentBackVideo', `med_${idType}_back_video`);
  store.getState().keepDocumentPreview({ idType, front: `file:///${idType}-front.jpg`, back: `file:///${idType}-back.jpg` });
}

/** The run-level captures every ID shares. */
function withRunLevel(store: Store) {
  store.getState().setMediaId('selfie', 'med_selfie');
  store.getState().setMediaId('proofOfAddress', 'med_poa');
  store.getState().setMediaId('addressPhoto', 'med_door');
}

describe("picking a different ID drops the earlier ID's evidence", () => {
  it('a number-only ID picked in place of a photographed one carries no photo or chip read', () => {
    const store = createVerificationStore(config(), READY);
    withRunLevel(store);
    photograph(store, 'pvc');
    store.setState({ chipData: CHIP });

    store.getState().setIdType('bvn' as IdType);

    const s = store.getState();
    expect(s.mediaIds.documentFront).toBeUndefined();
    expect(s.mediaIds.documentBack).toBeUndefined();
    expect(s.mediaIds.documentFrontVideo).toBeUndefined();
    expect(s.mediaIds.documentBackVideo).toBeUndefined();
    expect(s.chipData).toBeNull();
    expect(s.documentPreview).toBeNull();
    expect(s.mediaIds).toMatchObject({ selfie: 'med_selfie', proofOfAddress: 'med_poa', addressPhoto: 'med_door' });

    store.getState().setIdNumber('22222222222');
    store.getState().commitMultiIdSlot('id-type');
    expect(multiIdWireSlots(store.getState().multiIdSlots)).toEqual([{ idType: 'bvn', idNumber: '22222222222' }]);
    expect(store.getState().multiIdSlots[0]!.chipData).toBeUndefined();
  });

  it("a document ID picked after a number-only one does not submit its number", () => {
    const store = createVerificationStore(config({ multiId: undefined }), READY);
    store.getState().setIdType('bvn' as IdType);
    store.getState().setIdNumber('22222222222');
    photograph(store, 'pvc');
    expect(store.getState().idNumber).toBeNull();
    const request = buildVerifyRequest(store.getState(), undefined);
    expect(request.idType).toBe('pvc');
    expect(request.idNumber).toBeUndefined();
  });

  it('the same ID picked again keeps what it captured, its chip read and its number', () => {
    const store = createVerificationStore(config(), READY);
    photograph(store, 'pvc');
    store.setState({ chipData: CHIP, idNumber: 'A1234567' });
    store.getState().setIdType('pvc' as IdType);
    const s = store.getState();
    expect(s.mediaIds.documentFront).toBe('med_pvc_front');
    expect(s.chipData).toBe(CHIP);
    expect(s.idNumber).toBe('A1234567');
    expect(s.documentPreview?.idType).toBe('pvc');
  });
});

/** Two photographed IDs walked and committed, then refused at submission. */
function submittedTwoIds(): Store {
  const store = createVerificationStore(config(), READY);
  withRunLevel(store);
  photograph(store, 'pvc');
  store.getState().nextStep();
  expect(store.getState().currentStep).toBe('id-type');
  photograph(store, 'nin-slip');
  store.getState().nextStep();
  expect(store.getState().currentStep).toBe('bank-account');
  store.setState({ currentStep: 'submitted' });
  return store;
}

const refusal = (body: Record<string, unknown>) =>
  new VerificationApiError('One or more uploaded files are no longer available.', 400, 'invalid_media', body);

describe("Go back after a refusal that names one ID's photo", () => {
  it('reads the named ID off the refusal, and off a slot key alone', () => {
    expect(serverRefusalOf(refusal({ mediaKey: 'multiId0Front', idCheckIndex: 0, side: 'front' }))?.idCheck)
      .toEqual({ index: 0, side: 'front' });
    expect(refusedIdCheckOf({ mediaKey: 'multiId1BackVideo' })).toEqual({ index: 1, side: 'back' });
    expect(refusedIdCheckOf({ mediaKey: 'documentFront' })).toBeNull();
    expect(serverRefusalOf(refusal({}))?.idCheck).toBeNull();
  });

  it('refusal naming ID 1 of 2 reopens ID 1 on its camera with the refused side cleared', () => {
    const store = submittedTwoIds();
    const err = refusal({ mediaKey: 'multiId0Front', idCheckIndex: 0, side: 'front' });
    const named = serverRefusalOf(err)!;
    const target = recoveryStepFor(named.code, buildStepOrder(stepOrderOptions(store.getState())), {
      mediaKey: named.mediaKey,
    });
    expect(target).toBe('document-capture');

    store.getState().goBackAfterRefusal(target!, named.idCheck);

    let s = store.getState();
    expect(s.currentStep).toBe('document-capture');
    expect(s.selectedIdType).toBe('pvc');
    // On the camera, the refused front cleared and the back kept.
    expect(s.documentPreview).toBeNull();
    expect(s.mediaIds.documentFront).toBeUndefined();
    expect(s.mediaIds.documentFrontVideo).toBeUndefined();
    expect(s.mediaIds.documentBack).toBe('med_pvc_back');
    // ID 2 is held, still committed, behind the reopened one.
    expect(s.multiIdSlots).toEqual([]);
    expect(s.multiIdHeldSlots.map((slot) => slot.idType)).toEqual(['nin-slip']);
    expect(s.mediaIds.selfie).toBe('med_selfie');

    // Retake the front and Continue: back to the step after the IDs, both in.
    s.setMediaId('documentFront', 'med_pvc_front_2');
    store.getState().nextStep();
    s = store.getState();
    expect(s.currentStep).toBe('bank-account');
    expect(s.multiIdHeldSlots).toEqual([]);
    expect(s.multiIdSlotIndex).toBe(2);
    expect(multiIdWireSlots(s.multiIdSlots)).toEqual([
      { idType: 'pvc', documentFront: 'med_pvc_front_2', documentBack: 'med_pvc_back', documentBackVideo: 'med_pvc_back_video' },
      {
        idType: 'nin-slip',
        documentFront: 'med_nin-slip_front',
        documentBack: 'med_nin-slip_back',
        documentFrontVideo: 'med_nin-slip_front_video',
        documentBackVideo: 'med_nin-slip_back_video',
      },
    ]);
  });

  it('a different ID picked for the reopened one walks the IDs after it again', () => {
    const store = submittedTwoIds();
    store.getState().goBackAfterRefusal('document-capture', { index: 0, side: 'back' });
    store.getState().setIdType('bvn' as IdType);
    expect(store.getState().multiIdHeldSlots).toEqual([]);
    expect(store.getState().mediaIds.documentFront).toBeUndefined();
  });

  it('refusal naming no ID reopens the last ID, as before', () => {
    const store = submittedTwoIds();
    store.getState().goBackAfterRefusal('document-capture', null);
    const s = store.getState();
    expect(s.currentStep).toBe('document-capture');
    expect(s.selectedIdType).toBe('nin-slip');
    expect(s.mediaIds.documentFront).toBe('med_nin-slip_front');
    expect(s.documentPreview).toBeNull();
    expect(s.multiIdSlots.map((slot) => slot.idType)).toEqual(['pvc']);
    expect(s.multiIdHeldSlots).toEqual([]);
  });
});
