// The submission waits for a document recording still uploading.
//
// Continue waits only a bounded while for a side's recording, so nobody sits
// on a spinner; the upload carries on. A recording that landed after the
// verification was submitted was never sent with it, and the server sends a
// scanned side with no recording to manual review: every slow clip cost an
// honest applicant a review. The submission now waits for the uploads still on
// their way for the stills it sends, bounded, and sends whatever landed.

jest.mock('../presence/fs', () => ({ readJsonFile: () => ({}), writeJsonFile: () => undefined }));

const fakeApi = {
  submitted: [] as Record<string, unknown>[],
  startSession: jest.fn(async () => ({ sessionId: 'hs_wait', resumed: false })),
  verify: jest.fn(async (request: Record<string, unknown>) => {
    fakeApi.submitted.push(request);
    return { verificationId: 'ver_1', status: 'pending' };
  }),
  saveProgress: jest.fn(async () => undefined),
};

jest.mock('../services/api', () => ({
  ...jest.requireActual('../services/api'),
  createVerificationApi: () => fakeApi,
}));

import {
  dropCapture,
  emptySideRecordings,
  recordCapture,
  uploadDocumentSides,
  type DocumentRecordingSide,
  type SideRecordings,
} from '../lib/documentRecordings';
import {
  createDocumentRecordingUploads,
  SUBMIT_RECORDING_WAIT_MS,
  type PendingDocumentRecording,
} from '../lib/documentRecordingUploads';
import { submittedDocumentStills, withDocumentRecording } from '../store/document-recording-landing';
import { createVerificationStore } from '../store/verificationStore';
import type { IdType, ResolvedVerificationConfig } from '../types/config';

jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });

const flush = () => new Promise((resolve) => setImmediate(resolve));

/** Lets the promise chains settle while fake time runs. */
async function advance(ms: number) {
  await jest.advanceTimersByTimeAsync(ms);
  await flush();
}

function makeStore() {
  const store = createVerificationStore({
    apiKey: 'pk_test_wait',
    country: 'NG',
    deviceIntelligence: false,
    metadata: {},
  } as unknown as ResolvedVerificationConfig);
  store.setState({ selectedIdType: 'passport' as IdType });
  return store;
}

type Store = ReturnType<typeof makeStore>;

/** A recording upload the test lands (or fails) by hand. */
function deferredUpload() {
  let land: (id: string | null) => void = () => undefined;
  const promise = new Promise<string | null>((resolve) => {
    land = resolve;
  });
  return { promise, land: (id: string | null) => land(id) };
}

let stillCount = 0;

/** Continue, as the capture step runs it, with a recording that has not landed by its 50 ms wait. */
async function continueWith(
  store: Store,
  recordings: SideRecordings,
  side: DocumentRecordingSide,
  upload: Promise<string | null>,
) {
  const done = uploadDocumentSides(
    [
      {
        side,
        uri: `${side}.jpg`,
        recording: recordings[side].path,
        capture: recordings[side].capture,
        source: recordings[side].source,
      },
    ],
    {
      uploadStill: async () => `med_still_${++stillCount}`,
      uploadRecording: () => upload,
      setMediaId: store.getState().setMediaId,
      clearMediaIds: store.getState().clearMediaIds,
      attachRecording: store.getState().attachDocumentRecording,
      trackRecording: store.getState().trackDocumentRecording,
      isCurrent: (s, capture) => recordings[s].capture === capture,
      recordingWaitMs: 50,
    },
  );
  await advance(60);
  await done;
}

const lastMediaIds = () => (fakeApi.submitted.at(-1)?.['mediaIds'] ?? {}) as Record<string, unknown>;

beforeEach(() => {
  fakeApi.submitted = [];
  fakeApi.verify.mockClear();
});

afterAll(() => {
  jest.clearAllTimers();
});

describe('the submission and a document recording still uploading', () => {
  it('sends a recording that lands during its wait', async () => {
    const store = makeStore();
    await flush();
    const recordings = emptySideRecordings();
    recordCapture(recordings, 'front', 'front.mp4', 'camera');
    const upload = deferredUpload();
    await continueWith(store, recordings, 'front', upload.promise);
    expect(store.getState().mediaIds.documentFrontVideo).toBeUndefined();

    const submit = store.getState().submitAsync();
    await advance(3_000);
    expect(fakeApi.verify).not.toHaveBeenCalled();
    upload.land('med_video_front');
    await advance(0);
    await submit;

    expect(fakeApi.verify).toHaveBeenCalledTimes(1);
    expect(lastMediaIds()).toMatchObject({ documentFront: 'med_still_' + stillCount, documentFrontVideo: 'med_video_front' });
  });

  it('submits without a recording still on its way at the bound, and never fails for it', async () => {
    const store = makeStore();
    await flush();
    const recordings = emptySideRecordings();
    recordCapture(recordings, 'back', 'back.mp4', 'camera');
    const upload = deferredUpload();
    await continueWith(store, recordings, 'back', upload.promise);

    const submit = store.getState().submitAsync();
    await advance(SUBMIT_RECORDING_WAIT_MS - 1);
    expect(fakeApi.verify).not.toHaveBeenCalled();
    await advance(1);
    const result = await submit;

    expect(result.verificationId).toBe('ver_1');
    expect(lastMediaIds()).toHaveProperty('documentBack');
    expect(lastMediaIds()).not.toHaveProperty('documentBackVideo');
    // Landing afterwards changes nothing that was sent.
    upload.land('med_video_back');
    await advance(0);
    expect(lastMediaIds()).not.toHaveProperty('documentBackVideo');
  });

  it('submits at once when a recording upload fails', async () => {
    const store = makeStore();
    await flush();
    const recordings = emptySideRecordings();
    recordCapture(recordings, 'front', 'front.mp4', 'camera');
    const upload = deferredUpload();
    await continueWith(store, recordings, 'front', upload.promise);

    const submit = store.getState().submitAsync();
    upload.land(null);
    await advance(0);
    await submit;
    expect(lastMediaIds()).not.toHaveProperty('documentFrontVideo');
  });

  it("never waits for or sends a retaken side's late recording", async () => {
    const store = makeStore();
    await flush();
    const recordings = emptySideRecordings();
    recordCapture(recordings, 'front', 'front-take-1.mp4', 'camera');
    const old = deferredUpload();
    await continueWith(store, recordings, 'front', old.promise);

    // Retaken from the gallery: no recording of its own.
    dropCapture(recordings, 'front');
    store.getState().forgetStaleDocumentRecordings();
    recordCapture(recordings, 'front', null, 'upload');
    await continueWith(store, recordings, 'front', deferredUpload().promise);

    const submit = store.getState().submitAsync();
    await advance(0);
    await submit;
    expect(fakeApi.verify).toHaveBeenCalledTimes(1);
    old.land('med_video_front_take_1');
    await advance(0);
    expect(lastMediaIds()).not.toHaveProperty('documentFrontVideo');
    expect(store.getState().mediaIds.documentFrontVideo).toBeUndefined();
  });

  it('does not wait at all when no recording is on its way', async () => {
    const store = makeStore();
    await flush();
    const recordings = emptySideRecordings();
    recordCapture(recordings, 'front', 'front.mp4', 'camera');
    await continueWith(store, recordings, 'front', Promise.resolve('med_video_front'));

    // No fake time passes: a submission that waited would never settle here.
    await store.getState().submitAsync();
    expect(lastMediaIds()).toMatchObject({ documentFrontVideo: 'med_video_front' });
  });
});

describe('the wait itself', () => {
  const pending = (stillMediaId: string, landed: Promise<void>, isCurrent = () => true): PendingDocumentRecording => ({
    side: 'front',
    stillMediaId,
    isCurrent,
    landed,
  });

  it('resolves at once with nothing tracked, setting no timer', async () => {
    const uploads = createDocumentRecordingUploads();
    const setTimer = jest.fn();
    await uploads.settle(new Set(['med_a']), 1_000, { setTimer, clearTimer: () => undefined });
    expect(setTimer).not.toHaveBeenCalled();
  });

  it('waits only for the stills being submitted, of current captures', () => {
    const uploads = createDocumentRecordingUploads();
    const never = new Promise<void>(() => undefined);
    uploads.track(pending('med_a', never));
    uploads.track(pending('med_b', never));
    uploads.track(pending('med_c', never, () => false));
    expect(uploads.pendingFor(new Set(['med_a', 'med_c'])).map((p) => p.stillMediaId)).toEqual(['med_a']);
  });

  it('forgets retaken captures, and an upload once it settles', async () => {
    const uploads = createDocumentRecordingUploads();
    let current = true;
    let land: () => void = () => undefined;
    uploads.track(pending('med_a', new Promise<void>(() => undefined), () => current));
    uploads.track(pending('med_b', new Promise<void>((resolve) => (land = resolve))));
    current = false;
    uploads.forgetStale();
    current = true;
    expect(uploads.pendingFor(new Set(['med_a', 'med_b'])).map((p) => p.stillMediaId)).toEqual(['med_b']);
    land();
    await flush();
    expect(uploads.pendingFor(new Set(['med_b']))).toEqual([]);
  });
});

describe('a recording that lands after its ID was committed', () => {
  it('is filed in that ID, never in the next one', () => {
    const store = makeStore();
    store.getState().setMediaId('documentFront', 'med_pvc_front');
    store.getState().commitMultiIdSlot('id-type');
    expect(store.getState().multiIdSlots[0]?.documentFront).toBe('med_pvc_front');

    store.getState().attachDocumentRecording('front', 'med_pvc_front', 'med_pvc_front_video');
    expect(store.getState().multiIdSlots[0]?.documentFrontVideo).toBe('med_pvc_front_video');
    expect(store.getState().mediaIds.documentFrontVideo).toBeUndefined();
  });

  it('is dropped when no capture holds its still any more', () => {
    const state = {
      mediaIds: { documentFront: 'med_new' },
      multiIdSlots: [],
      multiIdHeldSlots: [],
      multiIdDrafts: {},
      documentCountryHint: null,
    };
    expect(withDocumentRecording(state, 'front', 'med_old', 'med_video')).toBeNull();
  });

  it("counts every committed ID's stills as submitted", () => {
    expect(
      submittedDocumentStills({
        mediaIds: { documentFront: 'med_c', selfie: 'med_selfie' },
        multiIdSlots: [
          { idType: 'pvc' as IdType, documentFront: 'med_a', documentBack: 'med_b' },
          { idType: 'bvn' as IdType },
        ],
      }),
    ).toEqual(new Set(['med_a', 'med_b', 'med_c']));
  });
});
