// The device reference the session start sent (the OS-vended install id).
jest.mock('../services/fingerprint-sources', () => ({
  ...jest.requireActual('../services/fingerprint-sources'),
  persistentDeviceId: jest.fn(async () => 'device-synthetic-rn'),
}));

import { createVerificationApi, VerificationApiError } from '../services/api';
import { restoreAttemptProgress } from '../store/session';
import { createVerificationStore } from '../store/verificationStore';
import type { ResolvedVerificationConfig } from '../types/config';
import {
  RESTORED_FAILED,
  RESTORED_IDLE,
  RESTORED_LOADING,
  clearRestoredMedia,
  isRestoredMedia,
  loadRestoredPreview,
  restoredDocumentMediaIds,
  settledRestoredPreview,
  signatureTileView,
  uploadedPageView,
} from '../lib/restoredMedia';
import { resumedDocumentPreview, resumedDocumentSides } from '../lib/documentCapturePreview';

// ─── A resumed session's uploads show their real pictures ───────────────────
//
// Saved progress carries media ids, never bytes, so a session closed and
// reopened drew a blank ticked page where each upload had been (user,
// 2026-12-12). The tiles now ask the server for a restored upload's picture
// (`GET /session/:id/media/:mediaId`), once per media id, and fall back to the
// placeholder when it cannot load. A fresh upload keeps its local file and is
// never asked for.

const BASE = 'https://trust.example.test';
const KEY = 'pk_test_restored';
const SESSION = 'ses_resumed_1';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

function picture(bytes: Uint8Array, type: string): Response {
  return new Response(bytes.buffer as ArrayBuffer, { status: 200, headers: { 'content-type': type } });
}

function makeStore() {
  return createVerificationStore({
    apiKey: KEY,
    country: 'NG',
    metadata: {},
  } as unknown as ResolvedVerificationConfig);
}

// The store's debounced progress watcher must not hold jest open.
jest.useFakeTimers();

const realFetch = globalThis.fetch;
let fetchMock: jest.Mock;

beforeEach(() => {
  clearRestoredMedia();
  fetchMock = jest.fn();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = realFetch;
});

describe('sessionMediaPreview', () => {
  it('asks the session media route with the bearer and the device reference, and hands back the photo', async () => {
    fetchMock.mockResolvedValue(picture(JPEG, 'image/jpeg'));
    const api = createVerificationApi(BASE, KEY);
    const preview = await api.sessionMediaPreview(SESSION, 'med_restored_front');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/api/v1/session/${SESSION}/media/med_restored_front`);
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
    expect((init.headers as Record<string, string>)['X-SDK-Version']).toBeTruthy();
    expect((init.headers as Record<string, string>)['X-Myaza-Device-Id']).toBe('device-synthetic-rn');
    expect(preview).toEqual({ uri: 'data:image/jpeg;base64,/9j/4A==', isPdf: false });
  });

  it('draws a PDF as the PDF page, without encoding it', async () => {
    fetchMock.mockResolvedValue(picture(new Uint8Array([0x25, 0x50]), 'application/pdf'));
    const api = createVerificationApi(BASE, KEY);
    expect(await api.sessionMediaPreview(SESSION, 'med_restored_poa')).toEqual({ uri: '', isPdf: true });
  });

  it('throws on a refusal and never tells the flow about it', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'not_found' }), { status: 404 }));
    const onRefusal = jest.fn();
    const api = createVerificationApi(BASE, KEY, { onRefusal });
    await expect(api.sessionMediaPreview(SESSION, 'med_restored_front')).rejects.toBeInstanceOf(VerificationApiError);
    expect(onRefusal).not.toHaveBeenCalled();
  });
});

describe('restored media ids', () => {
  const progress = {
    step: 'supporting-documents',
    mediaIds: {
      documentFront: 'med_restored_front',
      documentBack: 'med_restored_back',
      proofOfAddress: 'med_restored_poa',
      selfie: 'med_restored_selfie',
      livenessVideo: 'med_restored_video',
    },
    data: {
      supportingDocuments: [
        { type: 'bank_statement', mediaId: 'med_restored_statement', method: 'uploaded' },
        { type: 'signature', mediaId: 'med_restored_signature', method: 'drawn' },
      ],
      businessApplication: { documents: [{ type: 'cac_certificate', mediaId: 'med_restored_company', fileName: '' }] },
      multiIdSlots: [{ idType: 'passport', documentFront: 'med_restored_slot_front' }],
    },
  };

  it('are the document kinds only, never a selfie or a video', () => {
    expect(restoredDocumentMediaIds(progress).sort()).toEqual(
      [
        'med_restored_back',
        'med_restored_company',
        'med_restored_front',
        'med_restored_poa',
        'med_restored_signature',
        'med_restored_slot_front',
        'med_restored_statement',
      ].sort(),
    );
  });

  it('are noted for the session on restore; a fresh upload is not', () => {
    const store = makeStore();
    store.getState().setSessionId(SESSION);
    restoreAttemptProgress(store, progress);
    expect(isRestoredMedia(SESSION, 'med_restored_front')).toBe(true);
    expect(isRestoredMedia(SESSION, 'med_restored_signature')).toBe(true);
    expect(isRestoredMedia(SESSION, 'med_restored_selfie')).toBe(false);
    expect(isRestoredMedia(SESSION, 'med_fresh_upload')).toBe(false);
    expect(isRestoredMedia('ses_other', 'med_restored_front')).toBe(false);
  });
});

describe('loadRestoredPreview', () => {
  it('asks once per media id', async () => {
    const load = jest.fn(async (_s: string, id: string) => ({ uri: `data:image/jpeg;base64,${id}`, isPdf: false }));
    const [a, b] = await Promise.all([
      loadRestoredPreview(load, SESSION, 'med_restored_front'),
      loadRestoredPreview(load, SESSION, 'med_restored_front'),
    ]);
    await loadRestoredPreview(load, SESSION, 'med_restored_front');
    expect(load).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
    expect(settledRestoredPreview(SESSION, 'med_restored_front')).toEqual(a);
    await loadRestoredPreview(load, SESSION, 'med_restored_back');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('keeps a refusal, so it is not asked again', async () => {
    const load = jest.fn(async () => {
      throw new VerificationApiError('Preview unavailable (404)', 404);
    });
    await expect(loadRestoredPreview(load, SESSION, 'med_restored_poa')).rejects.toThrow();
    await expect(loadRestoredPreview(load, SESSION, 'med_restored_poa')).rejects.toThrow();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('lets a later mount try again after a network failure', async () => {
    const load = jest
      .fn()
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockResolvedValueOnce({ uri: 'data:image/jpeg;base64,AA==', isPdf: false });
    await expect(loadRestoredPreview(load, SESSION, 'med_restored_poa')).rejects.toThrow();
    await expect(loadRestoredPreview(load, SESSION, 'med_restored_poa')).resolves.toEqual({
      uri: 'data:image/jpeg;base64,AA==',
      isPdf: false,
    });
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe('uploadedPageView', () => {
  it('shows a restored upload its fetched photo', async () => {
    fetchMock.mockResolvedValue(picture(JPEG, 'image/jpeg'));
    const api = createVerificationApi(BASE, KEY);
    const preview = await loadRestoredPreview((s, id) => api.sessionMediaPreview(s, id), SESSION, 'med_restored_poa');
    expect(uploadedPageView(null, { status: 'ready', preview })).toEqual({
      kind: 'photo',
      uri: 'data:image/jpeg;base64,/9j/4A==',
    });
  });

  it('pulses while it loads and falls back to the ticked page when it fails', () => {
    expect(uploadedPageView(null, RESTORED_LOADING)).toEqual({ kind: 'loading' });
    expect(uploadedPageView(null, RESTORED_FAILED)).toEqual({ kind: 'placeholder' });
  });

  it('draws a restored PDF as the PDF page a fresh one gets', () => {
    expect(uploadedPageView(null, { status: 'ready', preview: { uri: '', isPdf: true } })).toEqual({ kind: 'pdf' });
    expect(uploadedPageView({ uri: '', isPdf: true }, RESTORED_IDLE)).toEqual({ kind: 'pdf' });
  });

  it('prefers the server copy over a restored record’s stale local path', () => {
    const view = uploadedPageView(
      { uri: 'file:///old-run/statement.jpg', isPdf: false },
      { status: 'ready', preview: { uri: 'data:image/jpeg;base64,AA==', isPdf: false } },
    );
    expect(view).toEqual({ kind: 'photo', uri: 'data:image/jpeg;base64,AA==' });
  });

  it('leaves a fresh upload unchanged, and never fetches it', () => {
    expect(uploadedPageView({ uri: 'file:///fresh.jpg', isPdf: false }, RESTORED_IDLE)).toEqual({
      kind: 'photo',
      uri: 'file:///fresh.jpg',
    });
    // Idle is what the hook gives an id that did not come back with the session.
    expect(isRestoredMedia(SESSION, 'med_fresh_upload')).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('signatureTileView', () => {
  it('shows a restored drawn signature its saved picture', async () => {
    const store = makeStore();
    store.getState().setSessionId(SESSION);
    restoreAttemptProgress(store, {
      step: 'supporting-documents',
      data: { supportingDocuments: [{ type: 'signature', mediaId: 'med_restored_signature', method: 'drawn' }] },
    });
    expect(isRestoredMedia(SESSION, 'med_restored_signature')).toBe(true);
    fetchMock.mockResolvedValue(picture(PNG, 'image/png'));
    const api = createVerificationApi(BASE, KEY);
    const preview = await loadRestoredPreview(
      (s, id) => api.sessionMediaPreview(s, id),
      SESSION,
      'med_restored_signature',
    );
    expect((fetchMock.mock.calls[0] as [string])[0]).toBe(`${BASE}/api/v1/session/${SESSION}/media/med_restored_signature`);
    expect(signatureTileView(false, { status: 'ready', preview })).toEqual({
      kind: 'image',
      uri: 'data:image/png;base64,iVBORw==',
    });
  });

  it('keeps the drawing in hand, pulses while loading, and falls back to the pen mark', () => {
    expect(signatureTileView(true, RESTORED_IDLE)).toEqual({ kind: 'drawing' });
    expect(signatureTileView(false, RESTORED_LOADING)).toEqual({ kind: 'loading' });
    expect(signatureTileView(false, RESTORED_FAILED)).toEqual({ kind: 'pen' });
    expect(signatureTileView(false, RESTORED_IDLE)).toEqual({ kind: 'pen' });
  });
});

describe('a resumed ID reopens on its review', () => {
  const restored = (id: string) => id.startsWith('med_restored_');
  const state = {
    documentPreview: null,
    selectedIdType: 'drivers_license',
    mediaIds: { documentFront: 'med_restored_front', documentBack: 'med_restored_back' },
  };

  it('fetches both sides of a restored two-sided ID', () => {
    expect(resumedDocumentSides(state, true, restored)).toEqual({
      idType: 'drivers_license',
      front: 'med_restored_front',
      back: 'med_restored_back',
    });
    expect(resumedDocumentSides(state, false, restored)).toEqual({ idType: 'drivers_license', front: 'med_restored_front' });
  });

  it('leaves the camera for a fresh capture, a missing side, or a review still in memory', () => {
    expect(resumedDocumentSides({ ...state, mediaIds: { documentFront: 'med_fresh_front' } }, false, restored)).toBeNull();
    expect(resumedDocumentSides({ ...state, mediaIds: { documentFront: 'med_restored_front' } }, true, restored)).toBeNull();
    const inMemory = { idType: 'drivers_license', front: 'file:///front.jpg', back: 'file:///back.jpg' };
    expect(resumedDocumentSides({ ...state, documentPreview: inMemory }, true, restored)).toBeNull();
  });

  it('builds the review from the fetched photos; a side that is not a photo leaves the camera', () => {
    const sides = { idType: 'drivers_license', front: 'med_restored_front', back: 'med_restored_back' };
    const front = { uri: 'data:image/jpeg;base64,AA==', isPdf: false };
    const back = { uri: 'data:image/jpeg;base64,AQ==', isPdf: false };
    expect(resumedDocumentPreview(sides, front, back)).toEqual({
      idType: 'drivers_license',
      front: front.uri,
      back: back.uri,
    });
    expect(resumedDocumentPreview(sides, front, null)).toBeNull();
    expect(resumedDocumentPreview(sides, front, { uri: '', isPdf: true })).toBeNull();
  });
});
