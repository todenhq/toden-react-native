import { readFileSync } from 'fs';
import { join } from 'path';

import { keptDocumentPreview, restoredRecordings } from '../lib/documentCapturePreview';
import { dropCapture, emptySideRecordings, recordCapture, uploadDocumentSides } from '../lib/documentRecordings';
import { createVerificationApi, type UploadCapture } from '../services/api';

// ─── Each document upload says how it was captured ───────────────────────────
//
// `capture` on the upload form: `camera` for a photo the SDK's own camera took
// (cropped or re-encoded after, still camera), `upload` for a file the person
// picked. The ID's sides, proof of address, supporting and company documents
// and the address photo carry it; a selfie or recording never does. Mirrors
// the web and Flutter SDKs. Synthetic values only.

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

/** The form one upload sent. */
async function sentForm(run: (api: ReturnType<typeof createVerificationApi>) => Promise<unknown>): Promise<FormData> {
  const fetchMock = jest.fn(async () => new Response(JSON.stringify({ mediaId: 'm1' }), { status: 200 }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  await run(createVerificationApi('https://api.example', 'pk_test_x'));
  const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
  const upload = calls.find(([url]) => url.endsWith('/api/v1/upload'));
  expect(upload).toBeDefined();
  return upload![1].body as FormData;
}

describe('the upload form', () => {
  const jpeg = { uri: 'file:///a.jpg', type: 'image/jpeg' };

  it('says camera for a photo the SDK camera took', async () => {
    const form = await sentForm((api) => api.upload(jpeg, 'document_front', { capture: 'camera' }));
    expect(form.get('capture')).toBe('camera');
  });

  it('says upload for a file the person picked', async () => {
    const form = await sentForm((api) => api.upload(jpeg, 'proof_of_address', { capture: 'upload' }));
    expect(form.get('type')).toBe('proof_of_address');
    expect(form.get('capture')).toBe('upload');
  });

  it('says nothing when not told (a selfie, a recording)', async () => {
    const form = await sentForm((api) => api.upload(jpeg, 'selfie'));
    expect(form.get('capture')).toBeNull();
  });
});

describe('the signed capture of a camera photo', () => {
  const jpeg = { uri: 'file:///doc.jpg', type: 'image/jpeg' };

  /** Uploads once with the hashing hook, and answers what it kept. */
  async function kept(capture: UploadCapture | undefined, hash: (uri: string) => Promise<string | undefined>) {
    globalThis.fetch = jest.fn(async () => new Response(JSON.stringify({ mediaId: 'med_doc' }), { status: 200 })) as unknown as typeof fetch;
    const keep = jest.fn();
    const hashed = jest.fn(hash);
    const api = createVerificationApi('https://api.example', 'pk_test_x', { cameraUploads: { hash: hashed, keep } });
    const mediaId = await api.upload(jpeg, 'document_front', capture ? { capture } : {});
    return { mediaId, keep, hashed };
  }

  it("hashes the file the app's camera took and keeps it beside the media id the server answered", async () => {
    const { mediaId, keep, hashed } = await kept('camera', async () => 'a'.repeat(64));
    expect(mediaId).toBe('med_doc');
    expect(hashed).toHaveBeenCalledWith('file:///doc.jpg');
    expect(keep).toHaveBeenCalledWith('med_doc', 'a'.repeat(64));
  });

  it('never hashes a picked file or an upload that names no capture', async () => {
    for (const capture of ['upload', undefined] as const) {
      const { keep, hashed } = await kept(capture, async () => 'a'.repeat(64));
      expect(hashed).not.toHaveBeenCalled();
      expect(keep).not.toHaveBeenCalled();
    }
  });

  it('keeps the upload when the hash cannot be made', async () => {
    const { mediaId, keep } = await kept('camera', async () => {
      throw new Error('unreadable');
    });
    expect(mediaId).toBe('med_doc');
    expect(keep).not.toHaveBeenCalled();
  });
});

describe("the ID's sides", () => {
  it("upload each side with its own photo's source", async () => {
    const recordings = emptySideRecordings();
    recordCapture(recordings, 'front', 'file:///front.mp4', 'camera');
    recordCapture(recordings, 'back', null, 'upload');
    const sent: [string, UploadCapture | null][] = [];
    await uploadDocumentSides(
      (['front', 'back'] as const).map((side) => ({
        side,
        uri: `file:///${side}.jpg`,
        recording: recordings[side].path,
        capture: recordings[side].capture,
        source: recordings[side].source,
      })),
      {
        uploadStill: async (_uri, side, source) => {
          sent.push([side, source]);
          return `med_${side}`;
        },
        uploadRecording: async () => null,
        setMediaId: () => undefined,
        clearMediaIds: () => undefined,
        attachRecording: () => undefined,
        trackRecording: () => undefined,
        isCurrent: () => true,
        recordingWaitMs: 10,
      },
    );
    expect(sent).toEqual([
      ['front', 'camera'],
      ['back', 'upload'],
    ]);
  });

  it('a retaken side forgets the old source until its new photo is in', () => {
    const recordings = emptySideRecordings();
    recordCapture(recordings, 'front', null, 'upload');
    dropCapture(recordings, 'front');
    expect(recordings.front.source).toBeNull();
  });

  it("a restored review keeps each side's source, so a retake of one still sends the other's", () => {
    const recordings = emptySideRecordings();
    recordCapture(recordings, 'front', 'file:///f.mp4', 'camera');
    recordCapture(recordings, 'back', null, 'upload');
    const kept = keptDocumentPreview('pvc', 'file:///f.jpg', 'file:///b.jpg', recordings);
    expect(kept).toMatchObject({ frontSource: 'camera', backSource: 'upload' });
    const restored = restoredRecordings(kept);
    dropCapture(restored, 'back');
    expect(restored.front.source).toBe('camera');
  });

  describe('DocumentCaptureStep', () => {
    const src = readFileSync(join(__dirname, '../screens/DocumentCaptureStep.tsx'), 'utf8');

    it('stores the live camera photo as camera and the cropped gallery photo as upload', () => {
      expect(src).toContain("await storeCapture(upright, 'camera', videoPath, carded !== rawUri, original);");
      expect(src).toContain("void storeCapture(out, 'upload', null, false, pickedDetailsRef.current);");
      expect(src).toContain("recordCapture(recordingsRef.current, side, source === 'camera' ? videoPath : null, source)");
    });

    it("sends each still's source, and none with the recordings", () => {
      expect(src).toContain('source: recordings.front.source');
      expect(src).toContain('source: recordings.back.source');
      expect(src).toContain('source ? { capture: source } : {}');
      expect(src).toContain("api.upload({ uri: small, type: 'video/mp4' }, type, { maxBytes: MAX_VIDEO_BYTES })");
    });
  });
});

describe('proof of address', () => {
  const attach = readFileSync(join(__dirname, '../screens/usePoaAttach.ts'), 'utf8');
  const step = readFileSync(join(__dirname, '../screens/ProofOfAddressStep.tsx'), 'utf8');

  it('says camera for the SDK camera photo', () => {
    // Saved behind its preview (lib/photoSave.ts), still tagged as the camera's.
    expect(attach).toContain("uploadPhoto(taken, 'proof-of-address.jpg', 'camera')");
  });

  it('says upload for the library photo, a Files image and a PDF', () => {
    expect(attach).toContain("uploadPhoto(asset, asset.fileName ?? 'proof-of-address.jpg', 'upload')");
    expect(attach).toContain("uploadPhoto(photo, asset.name ?? 'proof-of-address.jpg', 'upload')");
    expect(attach).toContain("capture: 'upload',");
  });

  it('sends what it was told', () => {
    expect(step).toContain("api.upload({ uri, type: mimeType, name }, 'proof_of_address', { capture })");
  });
});

describe('supporting and company documents, and the address photo', () => {
  const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

  it('the shared document picker says camera for the SDK camera and upload otherwise', () => {
    const picker = read('screens/useBusinessDocumentAttach.ts');
    expect(picker).toContain("attachPhoto(slot, taken, `${slot.key}.jpg`, 'camera')");
    expect(picker).toContain("attachPhoto(slot, asset, `${slot.key}.jpg`, 'upload')");
    expect(picker).toContain("attachPhoto(slot, photo, asJpegName(asset.name ?? slot.key), 'upload')");
    expect(picker).toContain("attach(slot, asset.uri, asset.mimeType, asset.name ?? slot.key, 'upload', asset.size)");
    expect(read('screens/SupportingDocumentsStep.tsx')).toContain("'supporting_document', { capture })");
    // A Sandbox sample (2026-12-12) is sent by its id instead.
    expect(read('screens/business-documents/useGroupUpload.ts')).toContain('sample ? { sampleId: sample.id } : { capture }');
  });

  it('the address photo says camera for the SDK camera and upload for the library', () => {
    const picker = read('screens/useAddressPhotoAttach.ts');
    expect(picker).toContain("'address-photo.jpg', 'camera')");
    expect(picker).toContain("result.canceled ? undefined : result.assets[0], 'address-photo.jpg', 'upload')");
    expect(read('screens/address/AddressEntranceStep.tsx')).toContain("'address_photo', { capture })");
  });
});
