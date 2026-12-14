// Back into a committed ID on a multi-ID flow reopens its REVIEW, with its
// photos, rather than the camera.
//
// Back already restored the ID's media ids, but the capture screen keeps its
// photos in its own state and nothing ever handed them over, so the slot held
// none and the screen opened on the camera for a document that was still
// perfectly good. The screen now hands its review to the store as it leaves
// (multi-ID only), the commit carries it in the ID's slot, Back restores it,
// and the screen opens on it; Continue there moves on without uploading again.
// Mirrors the Flutter SDK's multi_id_capture_back_test.dart.
//
// The screen itself needs a camera and a native runtime this package's tests
// do not have, so its side of the contract is held by a source check below.
import { readFileSync } from 'fs';
import { join } from 'path';
import { createVerificationStore } from '../store/verificationStore';
import { progressFromState } from '../store/session';
import {
  documentPreviewToRestore,
  keptDocumentPreview,
  restoredRecordings,
  type DocumentCapturePreview,
} from '../lib/documentCapturePreview';
import { dropCapture, emptySideRecordings, recordCapture } from '../lib/documentRecordings';
import { multiIdWireSlots } from '../lib/multi-id';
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
    multiId: { count: 2, minPassed: 2 },
    bankAccount: { enabled: true },
    metadata: {},
    ...over,
  }) as unknown as ResolvedVerificationConfig;

type Store = ReturnType<typeof createVerificationStore>;

const reviewOf = (idType: string): DocumentCapturePreview => ({
  idType,
  front: `file:///${idType}-front.jpg`,
  back: `file:///${idType}-back.jpg`,
  frontRecording: `file:///${idType}-front.mp4`,
  backRecording: `file:///${idType}-back.mp4`,
});

/**
 * One document ID through the capture screen, as the screen does it: the
 * sides are uploaded (their media ids set), then Continue hands the review
 * over and moves on.
 */
function captureDocument(store: Store, idType: string) {
  store.setState({ selectedIdType: idType as IdType, currentStep: 'document-capture' });
  store.getState().setMediaId('documentFront', `med_${idType}_front`);
  store.getState().setMediaId('documentBack', `med_${idType}_back`);
  store.getState().setMediaId('documentFrontVideo', `med_${idType}_front_video`);
  store.getState().keepDocumentPreview(reviewOf(idType));
  store.getState().nextStep();
}

/** What the capture screen opens on when it mounts now. */
function screenOpensOn(store: Store): { phase: 'review' | 'front'; front: string | null; back: string | null } {
  const restored = documentPreviewToRestore(store.getState());
  return restored
    ? { phase: 'review', front: restored.front, back: restored.back ?? null }
    : { phase: 'front', front: null, back: null };
}

const REVIEW_OF_PVC = { phase: 'review', front: 'file:///pvc-front.jpg', back: 'file:///pvc-back.jpg' };

describe('Back into the last ID on a multi-ID flow opens its review with its photos', () => {
  it.each([
    ['the bank account step', {}, 'bank-account'],
    [
      'the supporting documents step',
      {
        bankAccount: undefined,
        supportingDocuments: { enabled: true, types: [{ key: 'slip', label: 'Slip', required: true, idTypes: ['NG/pvc'] }] },
      },
      'supporting-documents',
    ],
    [
      'the questionnaire',
      { bankAccount: undefined, questionnaire: { enabled: true, fields: [{ key: 'q', label: 'Q', type: 'text' }] } },
      'questionnaire',
    ],
  ])('from %s', (_name, over, after) => {
    const store = createVerificationStore(config(over), READY);
    captureDocument(store, 'nin-slip');
    captureDocument(store, 'pvc');
    expect(store.getState().currentStep).toBe(after);

    store.getState().previousStep();

    expect(store.getState().currentStep).toBe('document-capture');
    expect(screenOpensOn(store)).toEqual(REVIEW_OF_PVC);
    // The uploads are back too, so Continue has nothing to send again.
    expect(store.getState().mediaIds).toMatchObject({
      documentFront: 'med_pvc_front',
      documentBack: 'med_pvc_back',
      documentFrontVideo: 'med_pvc_front_video',
    });
  });

  it("from the next ID's picker", () => {
    const store = createVerificationStore(config(), READY);
    captureDocument(store, 'pvc');
    expect(store.getState().currentStep).toBe('id-type');
    expect(screenOpensOn(store).phase).toBe('front');

    store.getState().previousStep();

    expect(store.getState().currentStep).toBe('document-capture');
    expect(screenOpensOn(store)).toEqual(REVIEW_OF_PVC);
    expect(store.getState().mediaIds.documentFront).toBe('med_pvc_front');
  });

  it('walks on again from the restored review without anything new uploaded', () => {
    const store = createVerificationStore(config(), READY);
    captureDocument(store, 'nin-slip');
    captureDocument(store, 'pvc');
    store.getState().previousStep();

    // Continue on a restored review: the screen hands the same review back
    // and moves on, uploading nothing (the screen's side is checked below).
    store.getState().keepDocumentPreview(reviewOf('pvc'));
    store.getState().nextStep();

    expect(store.getState().currentStep).toBe('bank-account');
    // The slot is committed with the uploads it had the first time.
    expect(store.getState().multiIdSlots[1]).toMatchObject({
      idType: 'pvc',
      documentFront: 'med_pvc_front',
      documentBack: 'med_pvc_back',
      documentFrontVideo: 'med_pvc_front_video',
    });
    // And Back once more still finds the review.
    store.getState().previousStep();
    expect(screenOpensOn(store)).toEqual(REVIEW_OF_PVC);
  });

  it('reaches an earlier ID through the picker with its own review', () => {
    const store = createVerificationStore(config({ multiId: { count: 3, minPassed: 2 } }), READY);
    captureDocument(store, 'nin-slip');
    captureDocument(store, 'pvc');
    expect(store.getState().currentStep).toBe('id-type');
    store.getState().previousStep(); // into pvc
    store.getState().previousStep(); // pvc's own Back: to the picker
    expect(store.getState().currentStep).toBe('id-type');
    store.getState().previousStep(); // into nin-slip
    expect(store.getState().selectedIdType).toBe('nin-slip');
    expect(screenOpensOn(store)).toEqual({
      phase: 'review',
      front: 'file:///nin-slip-front.jpg',
      back: 'file:///nin-slip-back.jpg',
    });
  });
});

describe('Where the review is not reopened', () => {
  it('a different ID picked after Back starts fresh on the camera', () => {
    const store = createVerificationStore(config(), READY);
    captureDocument(store, 'pvc');
    store.getState().previousStep();
    expect(screenOpensOn(store).phase).toBe('review');

    store.getState().setIdType('nin-slip' as IdType);

    expect(store.getState().documentPreview).toBeNull();
    expect(screenOpensOn(store).phase).toBe('front');
  });

  it('the same ID picked again keeps its review', () => {
    const store = createVerificationStore(config(), READY);
    captureDocument(store, 'pvc');
    store.getState().previousStep();
    store.getState().setIdType('pvc' as IdType);
    expect(screenOpensOn(store)).toEqual(REVIEW_OF_PVC);
  });

  it('a review whose uploads are gone', () => {
    const store = createVerificationStore(config(), READY);
    captureDocument(store, 'pvc');
    store.getState().previousStep();
    store.getState().clearMediaIds(['documentBack']);
    expect(screenOpensOn(store).phase).toBe('front');
    store.getState().clearMediaIds(['documentFront']);
    expect(screenOpensOn(store).phase).toBe('front');
  });

  it('the next ID, which opens on its own camera', () => {
    const store = createVerificationStore(config(), READY);
    captureDocument(store, 'pvc');
    store.setState({ selectedIdType: 'nin-slip' as IdType, currentStep: 'document-capture' });
    expect(screenOpensOn(store).phase).toBe('front');
  });

  it('a single-ID flow keeps nothing and opens the capture as before', () => {
    const store = createVerificationStore(config({ multiId: undefined }), READY);
    captureDocument(store, 'pvc');
    expect(store.getState().currentStep).toBe('bank-account');
    expect(store.getState().documentPreview).toBeNull();

    store.getState().previousStep();

    expect(store.getState().currentStep).toBe('document-capture');
    expect(store.getState().mediaIds.documentFront).toBe('med_pvc_front');
    expect(screenOpensOn(store).phase).toBe('front');
  });
});

describe('The kept review stays on the device', () => {
  it('is not saved with the progress, nor sent with the checks', () => {
    const store = createVerificationStore(config(), READY);
    captureDocument(store, 'nin-slip');
    captureDocument(store, 'pvc');
    expect(store.getState().multiIdSlots[1]?.preview).toEqual(reviewOf('pvc'));
    expect(JSON.stringify(progressFromState(store.getState()))).not.toContain('file:///');
    expect(JSON.stringify(multiIdWireSlots(store.getState().multiIdSlots))).not.toContain('file:///');

    store.getState().previousStep();
    expect(store.getState().documentPreview).toEqual(reviewOf('pvc'));
    expect(JSON.stringify(progressFromState(store.getState()))).not.toContain('file:///');
  });
});

describe('The clips a restored review carries', () => {
  it('hands each side its own clip over as the screen leaves', () => {
    const recordings = emptySideRecordings();
    recordCapture(recordings, 'front', 'file:///f.mp4');
    recordCapture(recordings, 'back', 'file:///b.mp4');
    expect(keptDocumentPreview('pvc', 'file:///f.jpg', 'file:///b.jpg', recordings)).toEqual({
      idType: 'pvc',
      front: 'file:///f.jpg',
      back: 'file:///b.jpg',
      frontRecording: 'file:///f.mp4',
      backRecording: 'file:///b.mp4',
    });
    // A one-sided ID keeps no back.
    expect(keptDocumentPreview('pvc', 'file:///f.jpg', null, recordings)).toEqual({
      idType: 'pvc',
      front: 'file:///f.jpg',
      frontRecording: 'file:///f.mp4',
    });
  });

  it("keeps the other side's clip when one side is retaken", () => {
    const recordings = restoredRecordings(reviewOf('pvc'));
    expect(recordings.front.path).toBe('file:///pvc-front.mp4');
    dropCapture(recordings, 'back');
    expect(recordings.front.path).toBe('file:///pvc-front.mp4');
    expect(recordings.back.path).toBeNull();
  });
});

// The screen's side of the contract, which the store tests above take on trust.
describe('DocumentCaptureStep', () => {
  const src = readFileSync(join(__dirname, '../screens/DocumentCaptureStep.tsx'), 'utf8');
  const handleContinue = src.slice(src.indexOf('const handleContinue'), src.indexOf('uploadDocumentSides(\n'));
  const retake = src.slice(src.indexOf('const retake ='), src.indexOf('const cropper'));
  const advance = src.slice(src.indexOf('const advance ='), src.indexOf('const handleContinue'));

  it('opens on the restored review with its photos', () => {
    // The in-memory review first, else a resumed session's (useResumedDocumentReview).
    expect(src).toMatch(/useState\(\(\) => documentPreviewToRestore\(store\.getState\(\)\) \?\? resumed\)/);
    expect(src).toMatch(/useState<DocumentCapturePhase>\(restoredReview \? 'review' : 'front'\)/);
    expect(src).toMatch(/useState<string \| null>\(restoredReview\?\.front \?\? null\)/);
    expect(src).toMatch(/useState<string \| null>\(restoredReview\?\.back \?\? null\)/);
    expect(src).toMatch(/useRef\(restoredReview \? restoredRecordings\(restoredReview\) : emptySideRecordings\(\)\)/);
  });

  it('moves on from a restored review without uploading again', () => {
    // Unless the review came back from the country hint, which is checked again.
    expect(handleContinue).toMatch(/if \(restored && !recheckRestored\) \{\s*advance\(\);\s*return;\s*\}/);
    expect(handleContinue.indexOf('if (restored && !recheckRestored)')).toBeLessThan(
      handleContinue.indexOf('setUploading(true)'),
    );
  });

  it('ends the restored review on any retake', () => {
    expect(retake).toContain('setRestored(false)');
  });

  it('hands its review over before it moves on', () => {
    expect(advance).toMatch(/keepDocumentPreview\(/);
    expect(advance.indexOf('keepDocumentPreview(')).toBeLessThan(advance.indexOf('nextStep()'));
  });
});
