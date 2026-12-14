import { readFileSync } from 'fs';
import { join } from 'path';

import { createVerificationApi, VerificationApiError } from '../services/api';
import { withRetry } from '../services/retry';
import { savePhoto, type PhotoSaveStatus } from '../lib/photoSave';
import {
  UPLOAD_TIMEOUT_MS,
  UploadTimeoutError,
  classifyUploadError,
  createUploadErrorSheet,
  uploadErrorSheetView,
  uploadErrorSuggestsAnotherFile,
  SELFIE_UPLOAD_MESSAGE_KEYS,
  withMessageKeys,
  type UploadErrorKind,
  type UploadErrorSheetState,
} from '../lib/uploadError';
import { createExitQueue } from '../components/viewfinder/photoMode';
import { UPLOAD_ERROR_FIXED_TEXTS } from '../i18n/fixed/uploadError';
import { FIXED_TEXTS } from '../i18n/fixed';
import { defaultText } from '../i18n/translate';

// ─── A failed upload opens the error sheet (user, 2026-12-12) ────────────────
//
// "I tried to upload a document and it did not work because of internet
// connectivity. No error was shown." Every upload path now opens one sheet:
// the kind of failure as its title, what to do as its line, Try again (the
// same file) and Close or Choose another file. The kinds and their order are
// the web and Flutter SDKs' own (lib/uploadError.ts). Synthetic files only.

const SRC = join(__dirname, '..');
const code = (rel: string) =>
  readFileSync(join(SRC, rel), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

const api400 = (message: string, body: Record<string, unknown> = {}) => new VerificationApiError(message, 400, undefined, body);

describe('classifyUploadError: one closed set of kinds', () => {
  const kind = (error: unknown, offline?: boolean): UploadErrorKind =>
    classifyUploadError(error, offline === undefined ? {} : { offline }).kind;

  it('no answer at all is no internet connection', () => {
    expect(kind(new TypeError('Network request failed'))).toBe('offline');
    expect(kind(new VerificationApiError('', 0))).toBe('offline');
  });

  it('the device saying it is offline wins over anything the error says', () => {
    expect(kind(new VerificationApiError('File too large', 413), true)).toBe('offline');
  });

  it('our own timeout, an abort and a gateway timeout took too long', () => {
    expect(kind(new UploadTimeoutError())).toBe('timeout');
    expect(kind(Object.assign(new Error('aborted'), { name: 'AbortError' }))).toBe('timeout');
    expect(kind(new VerificationApiError('Request timeout', 408))).toBe('timeout');
    expect(kind(new VerificationApiError('Gateway timeout', 504))).toBe('timeout');
  });

  it('a file too large, by status or by the server sentence', () => {
    expect(kind(new VerificationApiError('Request Entity Too Large', 413))).toBe('tooLarge');
    expect(kind(api400('File too large (max 25MB)'))).toBe('tooLarge');
  });

  it('a file type not supported, by status or by the server sentence', () => {
    expect(kind(new VerificationApiError('Unsupported Media Type', 415))).toBe('fileType');
    expect(kind(api400('mimeType one of image/jpeg, image/png, image/webp, video/webm, video/mp4, application/pdf'))).toBe('fileType');
    expect(kind(api400('Invalid MIME type for proof_of_address. Allowed: JPEG, PNG, WebP or PDF.'))).toBe('fileType');
  });

  it('a locked PDF is a file problem, said in our own translated words', () => {
    const failure = classifyUploadError(api400('This PDF is protected', { code: 'pdf_password_protected' }));
    expect(failure).toMatchObject({ kind: 'fileType', messageKey: 'general.error.pdfPasswordProtected', serverMessage: null });
  });

  it('a server fault is our side, after the more specific kinds', () => {
    expect(kind(new VerificationApiError('upload_failed', 500, 'upload_failed'))).toBe('server');
    expect(kind(new VerificationApiError('storage_unavailable', 503))).toBe('server');
    // 504 is a timeout first, not a server fault.
    expect(kind(new VerificationApiError('x', 504))).toBe('timeout');
    // A 413 from a proxy says "too large" before it is a 4xx or a 5xx.
    expect(kind(new VerificationApiError('Payload too large', 500))).toBe('tooLarge');
  });

  it('anything else is a plain upload failure, with the server sentence when it is one', () => {
    expect(classifyUploadError(api400('file is required'))).toMatchObject({ kind: 'other', serverMessage: 'file is required' });
    expect(classifyUploadError(api400('bad_request')).serverMessage).toBeNull();
    expect(classifyUploadError(api400('Request failed with status 418')).serverMessage).toBeNull();
    expect(classifyUploadError(api400(`A ${'very '.repeat(60)}long sentence`)).serverMessage).toBeNull();
    expect(classifyUploadError(new Error('Failed to read file at file:///x.jpg'))).toMatchObject({ kind: 'other', serverMessage: null });
  });

  it('names its texts after its kind', () => {
    expect(classifyUploadError(new TypeError('Network request failed'))).toEqual({
      kind: 'offline',
      titleKey: 'uploadError.offline.title',
      messageKey: 'uploadError.offline.body',
      serverMessage: null,
    });
  });

  it('offers another file only when the file is the problem', () => {
    const kinds: UploadErrorKind[] = ['offline', 'timeout', 'tooLarge', 'fileType', 'server', 'other'];
    expect(kinds.filter(uploadErrorSuggestsAnotherFile)).toEqual(['tooLarge', 'fileType']);
  });
});

describe('the sheet\'s words', () => {
  it('every kind has a title and a line, in UK English without em dashes', () => {
    for (const kind of ['offline', 'timeout', 'tooLarge', 'fileType', 'server', 'other']) {
      expect(FIXED_TEXTS[`uploadError.${kind}.title`]).toBeTruthy();
      expect(FIXED_TEXTS[`uploadError.${kind}.body`]).toBeTruthy();
    }
    for (const text of Object.values(UPLOAD_ERROR_FIXED_TEXTS)) expect(text).not.toMatch(/—/);
    expect(UPLOAD_ERROR_FIXED_TEXTS['uploadError.offline.title']).toBe('No internet connection');
    expect(UPLOAD_ERROR_FIXED_TEXTS['uploadError.offline.body']).toBe(
      'Check your connection and try again. Your document has not been sent.',
    );
    expect(UPLOAD_ERROR_FIXED_TEXTS['uploadError.server.body']).toBe('Something went wrong on our side. Try again in a moment.');
  });

  it('Choose another file only where the step can pick one', () => {
    const state = (error: unknown, chooseAnother?: () => void): UploadErrorSheetState => ({
      info: classifyUploadError(error),
      actions: { retry: () => {}, ...(chooseAnother ? { chooseAnother } : {}) },
    });
    const tooLarge = new VerificationApiError('File too large', 413);
    expect(uploadErrorSheetView(state(tooLarge, () => {})).secondaryKey).toBe('uploadError.chooseAnother');
    expect(uploadErrorSheetView(state(tooLarge)).secondaryKey).toBe('uploadError.close');
    expect(uploadErrorSheetView(state(new TypeError('Network request failed'), () => {})).secondaryKey).toBe('uploadError.close');
    expect(uploadErrorSheetView(state(new TypeError('Network request failed'))).icon).toBe('wifi-off');
  });

  it('shows the server sentence as the line when there is one', () => {
    const view = uploadErrorSheetView({ info: classifyUploadError(api400('file is required')), actions: { retry: () => {} } });
    expect(view.message).toBe('file is required');
  });
});

// ─── The upload itself, with no connection ───────────────────────────────────

const realFetch = globalThis.fetch;
const realXhr = (globalThis as { XMLHttpRequest?: unknown }).XMLHttpRequest;
/** The local files the uploads read, in order. */
let opened: string[] = [];

beforeEach(() => {
  opened = [];
  // uriToBlob reads the local file through XHR; hand back a small JPEG blob.
  (globalThis as { XMLHttpRequest?: unknown }).XMLHttpRequest = class {
    response: Blob | null = null;
    responseType = '';
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    open(_method: string, uri: string): void {
      opened.push(uri);
    }
    send(): void {
      this.response = new Blob(['x'], { type: 'image/jpeg' });
      this.onload?.();
    }
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
  (globalThis as { XMLHttpRequest?: unknown }).XMLHttpRequest = realXhr;
  jest.useRealTimers();
});

function offline(): jest.Mock {
  const fetchMock = jest.fn(async () => {
    throw new TypeError('Network request failed');
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

const t = defaultText;
const FILE = { uri: 'file:///synthetic/poa.jpg', type: 'image/jpeg', name: 'poa.jpg' };

/**
 * A step's upload as every path writes it: withRetry around api.upload, the
 * catch opening the sheet with the same file to send again.
 */
function stepUpload(sheet: ReturnType<typeof createUploadErrorSheet>, api: ReturnType<typeof createVerificationApi>) {
  const upload = async (file: typeof FILE): Promise<boolean> => {
    try {
      await withRetry(() => api.upload(file, 'proof_of_address', { capture: 'upload' }), { baseDelayMs: 1 });
      return true;
    } catch (e) {
      sheet.show(e, { retry: () => void upload(file) });
      return false;
    }
  };
  return upload;
}

describe('an upload with no connection', () => {
  it('opens the sheet with No internet connection and its line', async () => {
    offline();
    let state: UploadErrorSheetState | null = null;
    const sheet = createUploadErrorSheet((next) => (state = next));
    const upload = stepUpload(sheet, createVerificationApi('https://api.example', 'pk_test_x'));
    await expect(upload(FILE)).resolves.toBe(false);
    expect(state).not.toBeNull();
    const view = uploadErrorSheetView(state!);
    expect(t(view.titleKey)).toBe('No internet connection');
    expect(view.message ?? t(view.messageKey)).toBe('Check your connection and try again. Your document has not been sent.');
    expect(t(view.primaryKey)).toBe('Try again');
    expect(t(view.secondaryKey)).toBe('Close');
  });

  it('Try again sends the same file again', async () => {
    const fetchMock = offline();
    const sheet = createUploadErrorSheet(() => {});
    const upload = stepUpload(sheet, createVerificationApi('https://api.example', 'pk_test_x'));
    await upload(FILE);
    const tries = fetchMock.mock.calls.length;
    expect(opened.every((uri) => uri === FILE.uri)).toBe(true);
    // The connection is back.
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ mediaId: 'm1' }), { status: 200 }));
    opened = [];
    sheet.retry();
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect(sheet.state).toBeNull();
    expect(fetchMock.mock.calls.length).toBe(tries + 1);
    expect(opened).toEqual([FILE.uri]);
  });

  it('closing changes nothing but the sheet', async () => {
    offline();
    const retry = jest.fn();
    const chooseAnother = jest.fn();
    const sheet = createUploadErrorSheet(() => {});
    sheet.show(new TypeError('Network request failed'), { retry, chooseAnother });
    sheet.close();
    expect(sheet.state).toBeNull();
    expect(retry).not.toHaveBeenCalled();
    expect(chooseAnother).not.toHaveBeenCalled();
  });

  it('a stalled upload is given up after the timeout and says it took too long', async () => {
    jest.useFakeTimers();
    globalThis.fetch = jest.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })));
        }),
    ) as unknown as typeof fetch;
    const api = createVerificationApi('https://api.example', 'pk_test_x');
    const sent = api.upload(FILE, 'proof_of_address');
    const outcome = sent.catch((e: unknown) => e);
    await jest.advanceTimersByTimeAsync(UPLOAD_TIMEOUT_MS);
    const error = await outcome;
    expect(error).toBeInstanceOf(UploadTimeoutError);
    expect(classifyUploadError(error).kind).toBe('timeout');
  });
});

// The selfie and its recording (user, 2026-12-12): the toast became the sheet.
// The line says "selfie", not "document"; Try again sends the same selfie
// and the same recording, with no retake.
describe('the selfie upload', () => {
  const SELFIE = { uri: 'file:///synthetic/selfie.jpg', type: 'image/jpeg' };
  const VIDEO = 'file:///synthetic/liveness.mp4';

  it("says the selfie's own line, the kind's title still", () => {
    const info = withMessageKeys(classifyUploadError(new TypeError('Network request failed')), SELFIE_UPLOAD_MESSAGE_KEYS);
    expect(t(info.titleKey)).toBe('No internet connection');
    expect(t(info.messageKey)).toBe('Your selfie could not be sent. Check your connection and try again.');
    expect(withMessageKeys(classifyUploadError(new VerificationApiError('x', 503)), SELFIE_UPLOAD_MESSAGE_KEYS).messageKey).toBe(
      'uploadError.server.body',
    );
  });

  it('a lost connection opens the sheet; Try again sends the same selfie and recording', async () => {
    const fetchMock = offline();
    let state: UploadErrorSheetState | null = null;
    const sheet = createUploadErrorSheet((next) => (state = next));
    const client = createVerificationApi('https://api.example', 'pk_test_x');
    const sent: Array<[string, string | null]> = [];
    // As useSelfieUpload: the selfie is the gate, the recording rides after it.
    const send = async (selfie: string, videoPath: string | null): Promise<void> => {
      sent.push([selfie, videoPath]);
      try {
        await client.upload({ uri: selfie, type: 'image/jpeg' }, 'selfie');
      } catch (err) {
        sheet.show(err, { retry: () => void send(selfie, videoPath), messageKeys: SELFIE_UPLOAD_MESSAGE_KEYS });
      }
    };
    await send(SELFIE.uri, VIDEO);
    expect(t(uploadErrorSheetView(state!).messageKey)).toBe('Your selfie could not be sent. Check your connection and try again.');
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ mediaId: 'm1' }), { status: 200 }));
    sheet.retry();
    await new Promise((r) => setTimeout(r, 0));
    expect(state).toBeNull();
    expect(sent).toEqual([
      [SELFIE.uri, VIDEO],
      [SELFIE.uri, VIDEO],
    ]);
  });

  it('is wired: the sheet in place of the toast, on both reviews, only for a failed send', () => {
    const hook = code('screens/liveness/useSelfieUpload.ts');
    expect(hook).not.toMatch(/toast\.show/);
    expect(hook).toMatch(/retry: \(\) => void uploadRef\.current\(selfie, videoPath\)/);
    expect(hook).toMatch(/messageKeys: SELFIE_UPLOAD_MESSAGE_KEYS/);
    expect(hook).toMatch(/verificationError\.code === 'upload_failed' \|\| verificationError\.code === 'network_error'/);
    expect(code('screens/LivenessStep.tsx').match(/\{upload\.uploadErrorSheet\}/g)?.length).toBe(2);
  });
});

describe('the address entrance photo', () => {
  it('opens the sheet from its send, Try again the same photo, Choose another the library', () => {
    const src = code('screens/address/AddressEntranceStep.tsx');
    expect(src).toMatch(/showUploadError\(err, \{ retry: \(\) => void uploadRef\.current\(photo\), chooseAnother: \(\) => chooseRef\.current\(\) \}\)/);
    expect(src).toMatch(/chooseRef\.current = \(\) => void choosePhoto\(\)/);
    expect(src).toMatch(/\{uploadError\.sheet\}/);
  });
});

describe('a camera photo saved behind its preview', () => {
  it('keeps the photo shown as failed, and Try again saves the same photo again', async () => {
    const fetchMock = offline();
    const api = createVerificationApi('https://api.example', 'pk_test_x');
    const sheet = createUploadErrorSheet(() => {});
    const statuses: (PhotoSaveStatus | null)[] = [];
    const photo = { uri: 'file:///synthetic/CAP_1.jpg', type: 'image/jpeg' };
    // usePhotoSave's job: the same photo and the same save, run again on retry.
    const save = (): Promise<boolean> =>
      savePhoto(
        async () => {
          try {
            await withRetry(() => api.upload(photo, 'proof_of_address', { capture: 'camera' }), { baseDelayMs: 1 });
            return true;
          } catch (e) {
            sheet.show(e, { retry: () => void save() });
            return false;
          }
        },
        (status) => statuses.push(status),
      );
    await save();
    expect(statuses).toEqual(['saving', 'failed']);
    expect(sheet.state?.info.kind).toBe('offline');

    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ mediaId: 'm1' }), { status: 200 }));
    opened = [];
    sheet.retry();
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect(opened).toEqual([photo.uri]);
    expect(statuses.slice(-2)).toEqual(['saving', null]);
  });

  it('closing the sheet leaves the failed photo shown, for its own Try again', async () => {
    offline();
    const api = createVerificationApi('https://api.example', 'pk_test_x');
    const sheet = createUploadErrorSheet(() => {});
    const statuses: (PhotoSaveStatus | null)[] = [];
    await savePhoto(
      async () => {
        try {
          await withRetry(() => api.upload(FILE, 'proof_of_address', { capture: 'camera' }), { baseDelayMs: 1 });
          return true;
        } catch (e) {
          sheet.show(e, { retry: () => {} });
          return false;
        }
      },
      (status) => statuses.push(status),
    );
    sheet.close();
    expect(sheet.state).toBeNull();
    expect(statuses).toEqual(['saving', 'failed']);
  });
});

describe('on iOS the next action waits for the sheet to go', () => {
  it('runs Try again only once the sheet has been dismissed', () => {
    const exits = createExitQueue(true);
    let state: UploadErrorSheetState | null = null;
    const sheet = createUploadErrorSheet((next) => (state = next), exits.leave);
    const retry = jest.fn();
    sheet.show(new TypeError('Network request failed'), { retry });
    sheet.retry();
    expect(state).toBeNull();
    expect(retry).not.toHaveBeenCalled();
    exits.dismissed();
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

// ─── Every upload path opens it ──────────────────────────────────────────────

describe('every upload path opens the sheet', () => {
  it('proof of address: the catch opens it, a camera photo retries through its save', () => {
    const src = code('screens/ProofOfAddressStep.tsx');
    expect(src).toMatch(/catch \(e\) \{[\s\S]*?showUploadError\(e, \{/);
    expect(src).toMatch(/capture === 'camera' \? failed\.current\.retryPhoto\(\) : void upload\(pick\)/);
    expect(src).toMatch(/\{uploadErrorSheet\}/);
    expect(src).toMatch(/failed\.current = \{ retryPhoto,/);
  });

  it('supporting documents: the upload and the signature save open it', () => {
    const src = code('screens/SupportingDocumentsStep.tsx');
    expect(src).toMatch(/capture === 'camera' \? failed\.current\.retryPhoto\(\) : void attach\(slot, uri, mimeType, name, capture\)/);
    expect(src).toMatch(/if \(!empty\) showUploadError\(err, \{ retry: \(\) => void sign\(slot, drawing\) \}\)/);
    expect(src).toMatch(/\{uploadErrorSheet\}/);
  });

  it('company documents: the group upload opens it and the step renders it', () => {
    const hook = code('screens/business-documents/useGroupUpload.ts');
    expect(hook).toMatch(/showUploadError\(e, \{/);
    // A sample's Try again sends the same sample (2026-12-12).
    expect(hook).toMatch(/capture === 'camera' \? failed\.current\.retryPhoto\(\) : void attach\(slot, uri, mimeType, name, capture, size, sample\)/);
    expect(hook).toMatch(/failed\.current\.retryPhoto = pickers\.retryPhoto/);
    const step = code('screens/BusinessDocumentsStep.tsx');
    expect(step).toMatch(/\{docs\.uploadErrorSheet\}/);
    expect(step).toMatch(/useGroupUpload\(\(slot\) => uploadInstead\(slot\)\)/);
  });

  it('the ID document sides: the sheet in place of a passing toast, Try again sends the sides again', () => {
    const src = code('screens/DocumentCaptureStep.tsx');
    expect(src).toMatch(/showUploadError\(err, \{ retry: \(\) => continueRef\.current\(\) \}\)/);
    expect(src).toMatch(/continueRef\.current = \(\) => void handleContinue\(\)/);
    expect(src).not.toMatch(/toast\.show/);
    // Drawn on the review and over the hand-over.
    expect(src.match(/\{uploadErrorSheet\}/g)?.length).toBe(2);
  });

  it('the sheet is the house sheet with the error hero, announced', () => {
    const src = code('components/UploadErrorSheet.tsx');
    expect(src).toMatch(/<FloatingSheet/);
    expect(src).toMatch(/<SheetIntro icon=\{view\.icon\} tone="error"/);
    expect(src).toMatch(/announceForAccessibility/);
    expect(src).toMatch(/createExitQueue\(Platform\.OS === 'ios'\)/);
  });
});
