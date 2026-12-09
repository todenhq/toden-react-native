import { createVerificationApi, VerificationApiError } from '../services/api';
import { isPdfPasswordProtected, uploadFailureMessage, uploadRefusalText } from '../services/uploadErrors';
import { createTextFn, defaultText } from '../i18n/translate';
import { ENGLISH_TEXTS } from '../i18n/english';
import { CUSTOMISABLE_KEYS } from '../i18n/customisable';

// ─── A password-locked PDF is refused with a sentence the person can act on ──
//
// A PDF that needs a password to open cannot be read, so the server refuses
// the upload with 400 { error: <English sentence>, code: 'pdf_password_protected' }.
// The step where the file was picked says so in the flow's language, instead
// of a generic "upload failed" that sends the person to retry the same file.

const SENTENCE =
  'This PDF is locked with a password. Upload a copy without the password, or a photo or screenshot of the page.';
const KEY = 'general.error.pdfPasswordProtected';

const realFetch = globalThis.fetch;
const realXhr = (globalThis as { XMLHttpRequest?: unknown }).XMLHttpRequest;

beforeEach(() => {
  // uriToBlob reads the local file through XHR; hand back a small PDF blob.
  (globalThis as { XMLHttpRequest?: unknown }).XMLHttpRequest = class {
    response: Blob | null = null;
    responseType = '';
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    open(): void {}
    send(): void {
      this.response = new Blob(['%PDF'], { type: 'application/pdf' });
      this.onload?.();
    }
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
  (globalThis as { XMLHttpRequest?: unknown }).XMLHttpRequest = realXhr;
});

/** Uploads a PDF through a fetch that answers [status] with [body]; returns what it threw. */
async function uploadRefusedWith(status: number, body: Record<string, unknown>): Promise<unknown> {
  globalThis.fetch = jest.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
  const api = createVerificationApi('https://api.example', 'pk_test_x');
  try {
    await api.upload({ uri: 'file:///a.pdf', type: 'application/pdf', name: 'a.pdf' }, 'proof_of_address', {
      capture: 'upload',
    });
  } catch (err) {
    return err;
  }
  throw new Error('the upload should have been refused');
}

describe('a password-locked PDF', () => {
  it('is a fixed text, so a workflow cannot reword it', () => {
    expect(ENGLISH_TEXTS[KEY]).toBe(SENTENCE);
    expect(CUSTOMISABLE_KEYS.has(KEY)).toBe(false);
  });

  it('is recognised from the upload refusal and replaces the step error', async () => {
    const err = await uploadRefusedWith(400, { error: SENTENCE, code: 'pdf_password_protected' });
    expect(err).toBeInstanceOf(VerificationApiError);
    expect(isPdfPasswordProtected(err)).toBe(true);
    // Proof of address.
    expect(uploadFailureMessage(err)).toBe(SENTENCE);
    // Supporting and company documents.
    expect(uploadRefusalText(err, defaultText('business.documents.errorUpload'))).toBe(SENTENCE);
  });

  it("is shown in the flow's language, not the server's English", async () => {
    const err = await uploadRefusedWith(400, { error: SENTENCE, code: 'pdf_password_protected' });
    const french = 'Ce PDF est verrouillé par un mot de passe.';
    const t = createTextFn(undefined, 'fr', {}, { [SENTENCE]: french });
    expect(uploadFailureMessage(err, t)).toBe(french);
    expect(uploadRefusalText(err, 'fallback', t)).toBe(french);
  });
});

describe('any other upload refusal', () => {
  it('keeps the old words when the 400 carries no code', async () => {
    const err = await uploadRefusedWith(400, { error: 'file is required' });
    expect(isPdfPasswordProtected(err)).toBe(false);
    expect(uploadFailureMessage(err)).toContain('could not read');
    expect(uploadRefusalText(err, 'the step error')).toBe('the step error');
  });

  it('keeps the step error for another code, a network failure or a non-API error', () => {
    const other = new VerificationApiError('nope', 400, 'nope', { error: 'nope', code: 'something_else' });
    for (const err of [other, new TypeError('Network request failed'), new Error('boom'), undefined]) {
      expect(uploadRefusalText(err, 'the step error')).toBe('the step error');
    }
  });
});
