import { appendUploadSession, createVerificationApi } from '../services/api';
import { createVerificationStore } from '../store/verificationStore';
import type { ResolvedVerificationConfig } from '../types/config';

// ─── Uploads name the attempt session, as the web SDK's do ───────────────────
//
// Core counts a document's uploads per attempt from the upload form's
// `sessionId`, and pairs an upload with the capture check run on it. The
// client is built before the session starts, so the id is read at upload time.
// Over 64 characters it is not sent (the web rule). Only the upload carries it.
// Mirrors the Flutter SDK's upload_session_test. Synthetic ids only.

// A session id set on the store schedules a progress save; never let it run.
jest.useFakeTimers();

const realFetch = globalThis.fetch;
const realXhr = (globalThis as { XMLHttpRequest?: unknown }).XMLHttpRequest;

beforeEach(() => {
  // uriToBlob reads the local file through XHR; hand back a small JPEG blob.
  (globalThis as { XMLHttpRequest?: unknown }).XMLHttpRequest = class {
    response: Blob | null = null;
    responseType = '';
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    open(): void {}
    send(): void {
      this.response = new Blob(['x'], { type: 'image/jpeg' });
      this.onload?.();
    }
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
  (globalThis as { XMLHttpRequest?: unknown }).XMLHttpRequest = realXhr;
});

function mockFetch() {
  const fetchMock = jest.fn(async () => new Response(JSON.stringify({ mediaId: 'm1' }), { status: 200 }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

/** The form the last upload sent. */
function lastUploadForm(fetchMock: jest.Mock): FormData {
  const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
  const upload = [...calls].reverse().find(([url]) => url.endsWith('/api/v1/upload'));
  expect(upload).toBeDefined();
  return upload![1].body as FormData;
}

async function sessionSent(sessionId?: () => string | null | undefined): Promise<FormDataEntryValue | null> {
  const fetchMock = mockFetch();
  const api = createVerificationApi('https://api.example', 'pk_test_x', sessionId ? { sessionId } : {});
  await expect(api.upload({ uri: 'file:///a.jpg', type: 'image/jpeg' }, 'document_front')).resolves.toBe('m1');
  return lastUploadForm(fetchMock).get('sessionId');
}

describe('the upload form', () => {
  it('carries the session when there is one', async () => {
    expect(await sessionSent(() => 'ses_attempt_1')).toBe('ses_attempt_1');
  });

  it('carries none when there is no session', async () => {
    expect(await sessionSent()).toBeNull();
    expect(await sessionSent(() => null)).toBeNull();
    expect(await sessionSent(() => undefined)).toBeNull();
    expect(await sessionSent(() => '')).toBeNull();
  });

  it('carries none when the id is longer than 64 characters', async () => {
    expect(await sessionSent(() => 'a'.repeat(64))).toBe('a'.repeat(64));
    expect(await sessionSent(() => 'a'.repeat(65))).toBeNull();
  });

  it('a source that throws sends none and still uploads', async () => {
    expect(
      await sessionSent(() => {
        throw new Error('not yet');
      }),
    ).toBeNull();
  });

  it('appends nothing else to the form', () => {
    const form = new FormData();
    appendUploadSession(form, () => 'ses_1');
    expect([...(form as unknown as Iterable<[string, unknown]>)].map(([k]) => k)).toEqual(['sessionId']);
  });
});

describe('the store binds its session', () => {
  function makeStore() {
    return createVerificationStore({
      apiKey: 'pk_test_x',
      country: 'NG',
      metadata: {},
    } as unknown as ResolvedVerificationConfig);
  }

  it('names no session before one starts, and the current one after', async () => {
    const store = makeStore();
    const fetchMock = mockFetch();
    const { api } = store.getState();

    await api.upload({ uri: 'file:///a.jpg', type: 'image/jpeg' }, 'document_front');
    expect(lastUploadForm(fetchMock).get('sessionId')).toBeNull();

    // The store's own /session/start settles first: this mock answers it with no
    // session id, and since the start also gathers the quick fingerprint
    // (services/device-intel/session-start.ts) it settles a few ticks later.
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    store.setState({ sessionId: 'ses_attempt_2' });
    await api.upload({ uri: 'file:///a.jpg', type: 'image/jpeg' }, 'document_back');
    expect(lastUploadForm(fetchMock).get('sessionId')).toBe('ses_attempt_2');
  });
});
