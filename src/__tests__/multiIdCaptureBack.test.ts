// Back onto the capture on a multi-ID flow.
//
// Every ID is committed on the way out of its capture, which clears the
// working capture. With no selfie, the step after the last ID (the bank
// account here) has the capture right behind it in the order, and Back used to
// land on an empty capture screen with no ID picked. It must reopen the last
// ID with its captures intact. Mirrors the web SDK's lib/capture-back.test.ts.
import { createVerificationStore } from '../store/verificationStore';
import { multiIdReopenStep } from '../store/multi-id-back';
import { stepOrderOptions } from '../store/derive';
import { buildStepOrder } from '../config/stepOrder';
import { recoveryStepFor } from '../lib/submit-recovery';
import type { IdType, ResolvedVerificationConfig } from '../types/config';
import type { ServerConfigState } from '../store/serverConfig';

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
    multiId: { count: 3, minPassed: 2 },
    bankAccount: { enabled: true },
    metadata: {},
    ...over,
  }) as unknown as ResolvedVerificationConfig;

type Store = ReturnType<typeof createVerificationStore>;

/** Captures one ID on its own screen and moves on, as the screens do: the
 *  capture screen hands its review over as it leaves. */
function capture(store: Store, id: string) {
  const idType = id as IdType;
  if (id === 'bvn') {
    store.setState({ selectedIdType: idType, idNumber: '22222222222', currentStep: 'id-input' });
  } else {
    store.setState({
      selectedIdType: idType,
      currentStep: 'document-capture',
      mediaIds: { ...store.getState().mediaIds, documentFront: `med_${idType}` },
    });
    store.getState().keepDocumentPreview({ idType, front: `file:///${idType}.jpg` });
  }
  store.getState().nextStep();
}

/** Walks three IDs, the last one a document, to the step after the capture. */
function walkThreeIds(over: Record<string, unknown> = {}): Store {
  const store = createVerificationStore(config(over), READY);
  for (const idType of ['bvn', 'nin-slip', 'pvc']) capture(store, idType);
  return store;
}

describe('Back from the bank account step on a multi-ID flow with no selfie', () => {
  it('reaches the bank step with every ID committed and nothing left on the capture', () => {
    const s = walkThreeIds().getState();
    expect(s.currentStep).toBe('bank-account');
    expect(s.multiIdSlots.map((slot) => slot.idType)).toEqual(['bvn', 'nin-slip', 'pvc']);
    expect(s.selectedIdType).toBeNull();
    expect(s.mediaIds.documentFront).toBeUndefined();
  });

  it("lands on the last ID's capture with its captures restored", () => {
    const store = walkThreeIds();
    store.getState().previousStep();
    const s = store.getState();
    expect(s.currentStep).toBe('document-capture');
    expect(s.selectedIdType).toBe('pvc');
    expect(s.mediaIds.documentFront).toBe('med_pvc');
    expect(s.documentPreview).toEqual({ idType: 'pvc', front: 'file:///pvc.jpg' });
    // The earlier IDs stay committed; only the last one is reopened.
    expect(s.multiIdSlots.map((slot) => slot.idType)).toEqual(['bvn', 'nin-slip']);
    expect(s.navDirection).toBe('back');
  });

  it('lands on the number screen with the number restored when the last ID is number-only', () => {
    const store = createVerificationStore(config({ multiId: { count: 2, minPassed: 2 } }), READY);
    capture(store, 'pvc');
    capture(store, 'bvn');
    expect(store.getState().currentStep).toBe('bank-account');
    store.getState().previousStep();
    expect(store.getState().currentStep).toBe('id-input');
    expect(store.getState().selectedIdType).toBe('bvn');
    expect(store.getState().idNumber).toBe('22222222222');
  });

  it('walks on to the bank step again once the reopened ID is confirmed', () => {
    const store = walkThreeIds();
    store.getState().previousStep();
    store.getState().nextStep();
    expect(store.getState().currentStep).toBe('bank-account');
    expect(store.getState().multiIdSlots.map((slot) => slot.idType)).toEqual(['bvn', 'nin-slip', 'pvc']);
  });
});

describe('Back onto the capture from every step after it on a multi-ID flow', () => {
  it.each([
    ['Proof of Address', { bankAccount: undefined, proofOfAddress: { enabled: true } }, 'proof-of-address'],
    [
      'supporting documents',
      { bankAccount: undefined, supportingDocuments: { enabled: true, types: [{ key: 'payslip', label: 'Payslip', required: true, idTypes: ['NG/bvn'] }] } },
      'supporting-documents',
    ],
    ['the address section', { bankAccount: undefined, addressCollection: { enabled: true } }, null],
    [
      'the questionnaire',
      { bankAccount: undefined, questionnaire: { enabled: true, fields: [{ key: 'q', label: 'Q', type: 'text' }] } },
      'questionnaire',
    ],
    ['the selfie', { bankAccount: undefined, enableSelfie: true, proofOfAddress: { enabled: true } }, 'liveness'],
  ])('%s', (_name, over, expected) => {
    const ready = expected === 'liveness'
      ? ({ ...READY, idTypes: READY.idTypes.map((row) => ({ ...row, features: { ...FEATURES, livenessCheck: true } })) } as ServerConfigState)
      : READY;
    const store = createVerificationStore(config(over), ready);
    for (const idType of ['bvn', 'nin-slip', 'pvc']) capture(store, idType);
    const after = store.getState().currentStep;
    if (expected) expect(after).toBe(expected);
    expect(after).not.toBe('document-capture');
    store.getState().previousStep();
    expect(store.getState().currentStep).toBe('document-capture');
    expect(store.getState().selectedIdType).toBe('pvc');
    expect(store.getState().mediaIds.documentFront).toBe('med_pvc');
  });
});

// The step after the last ID is worked out before that ID is committed, so a
// supporting document asked for only because of the last ID's type must still
// bring its step in.
describe('The step after the last ID on a multi-ID flow', () => {
  const slipFor = (idType: string) => ({
    bankAccount: undefined,
    supportingDocuments: {
      enabled: true,
      types: [{ key: 'slip', label: 'Slip', required: true, idTypes: [`NG/${idType}`] }],
    },
  });

  it('asks for a document scoped to the ID picked last', () => {
    expect(walkThreeIds(slipFor('pvc')).getState().currentStep).toBe('supporting-documents');
  });

  it('asks for a document scoped to an earlier ID', () => {
    expect(walkThreeIds(slipFor('nin-slip')).getState().currentStep).toBe('supporting-documents');
  });

  it('leaves the step out when the document is scoped to an ID nobody picked', () => {
    const store = walkThreeIds({ ...slipFor('passport'), proofOfAddress: { enabled: true } });
    expect(store.getState().currentStep).toBe('proof-of-address');
  });

  it("comes back to it after Back reopens the last ID and it is confirmed again", () => {
    const store = walkThreeIds(slipFor('pvc'));
    store.getState().previousStep();
    expect(store.getState().currentStep).toBe('document-capture');
    expect(store.getState().selectedIdType).toBe('pvc');
    store.getState().nextStep();
    expect(store.getState().currentStep).toBe('supporting-documents');
  });

  it('a single-ID flow asks for a document scoped to its ID', () => {
    const store = createVerificationStore(config({ ...slipFor('pvc'), multiId: undefined }), READY);
    capture(store, 'pvc');
    expect(store.getState().currentStep).toBe('supporting-documents');
  });
});

describe('Back it must leave alone', () => {
  it('a single-ID flow', () => {
    const store = createVerificationStore(config({ multiId: undefined }), READY);
    store.setState({ selectedIdType: 'pvc' as IdType, currentStep: 'bank-account' });
    expect(multiIdReopenStep(store.getState())).toBeNull();
    store.getState().previousStep();
    expect(store.getState().currentStep).toBe('document-capture');
    expect(store.getState().selectedIdType).toBe('pvc');
  });

  it('an ID still being walked: Back from its own capture keeps the earlier IDs committed', () => {
    const store = createVerificationStore(config(), READY);
    capture(store, 'bvn');
    store.setState({ selectedIdType: 'pvc' as IdType, currentStep: 'document-capture' });
    expect(multiIdReopenStep(store.getState())).toBeNull();
  });
});

// The server can switch the selfie off for one ID (its per-ID livenessCheck)
// while the workflow keeps enableSelfie on. The last ID then walks straight on
// to the steps after the capture, so Back must not aim at a selfie that never
// ran: the order used to read the selfie switch off the picked ID, which the
// commit had just cleared.
describe('Back on a multi-ID flow whose last ID has the selfie off on the server', () => {
  const mixed = (offFor: string) =>
    ({
      ...READY,
      idTypes: READY.idTypes.map((row) => ({
        ...row,
        features: { ...FEATURES, livenessCheck: (row as { idType: string }).idType !== offFor },
      })),
    }) as ServerConfigState;

  it("lands on the last ID's capture from the bank account step, not the selfie", () => {
    const store = createVerificationStore(config({ enableSelfie: true }), mixed('pvc'));
    for (const idType of ['bvn', 'nin-slip', 'pvc']) capture(store, idType);
    expect(store.getState().currentStep).toBe('bank-account');
    store.getState().previousStep();
    const s = store.getState();
    expect(s.currentStep).toBe('document-capture');
    expect(s.selectedIdType).toBe('pvc');
    expect(s.mediaIds.documentFront).toBe('med_pvc');
    expect(s.documentPreview).toEqual({ idType: 'pvc', front: 'file:///pvc.jpg' });
    expect(s.multiIdSlots.map((slot) => slot.idType)).toEqual(['bvn', 'nin-slip']);
  });

  it('still goes through the selfie when the LAST ID keeps it, whatever an earlier ID had', () => {
    const store = createVerificationStore(config({ enableSelfie: true }), mixed('pvc'));
    for (const idType of ['pvc', 'nin-slip', 'bvn']) capture(store, idType);
    expect(store.getState().currentStep).toBe('liveness');
  });

  it('a single-ID flow with the selfie off on the server backs onto its capture, as before', () => {
    const store = createVerificationStore(config({ enableSelfie: true, multiId: undefined }), mixed('pvc'));
    capture(store, 'pvc');
    expect(store.getState().currentStep).toBe('bank-account');
    store.getState().previousStep();
    expect(store.getState().currentStep).toBe('document-capture');
    expect(store.getState().selectedIdType).toBe('pvc');
  });
});

// A multi-ID submission refused because a document photo is no longer usable.
// The server names no ID (each ID's photos are claimed as part of its check,
// and the refusal names at most a top-level key), so Go back reopens the LAST
// ID with its captures rather than an empty capture screen.
describe('Go back after a refused document photo on a multi-ID flow', () => {
  it.each(['documentFront', 'documentBack'])("reopens the last ID's capture with its photo for %s", (mediaKey) => {
    const store = walkThreeIds();
    store.setState({ currentStep: 'submitted' });
    const target = recoveryStepFor('invalid_media', buildStepOrder(stepOrderOptions(store.getState())), { mediaKey });
    expect(target).toBe('document-capture');
    store.getState().goToStep(target!);
    const s = store.getState();
    expect(s.currentStep).toBe('document-capture');
    expect(s.selectedIdType).toBe('pvc');
    expect(s.mediaIds.documentFront).toBe('med_pvc');
    // The refused photo is retaken: its review is not reopened, or Continue
    // there would send the same photo again.
    expect(s.documentPreview).toBeNull();
    expect(s.multiIdSlots.map((slot) => slot.idType)).toEqual(['bvn', 'nin-slip']);
  });

  it('opens the number screen with its number when the last ID is number-only', () => {
    const store = createVerificationStore(config({ multiId: { count: 2, minPassed: 2 } }), READY);
    capture(store, 'pvc');
    capture(store, 'bvn');
    store.setState({ currentStep: 'submitted' });
    store.getState().goToStep('document-capture');
    expect(store.getState().currentStep).toBe('id-input');
    expect(store.getState().selectedIdType).toBe('bvn');
    expect(store.getState().idNumber).toBe('22222222222');
  });

  it('is a plain step change on a single-ID flow, whose capture still holds its photo', () => {
    const store = createVerificationStore(config({ multiId: undefined }), READY);
    capture(store, 'pvc');
    store.setState({ currentStep: 'submitted' });
    store.getState().goToStep('document-capture');
    expect(store.getState().currentStep).toBe('document-capture');
    expect(store.getState().selectedIdType).toBe('pvc');
    expect(store.getState().mediaIds.documentFront).toBe('med_pvc');
  });

  it('is a plain step change for a refusal another step owns', () => {
    const store = walkThreeIds();
    store.setState({ currentStep: 'submitted' });
    store.getState().goToStep('bank-account');
    expect(store.getState().currentStep).toBe('bank-account');
    expect(store.getState().multiIdSlots).toHaveLength(3);
  });
});
