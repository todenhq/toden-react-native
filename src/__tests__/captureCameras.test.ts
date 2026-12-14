import { existsSync, readFileSync } from 'fs';
import { join, resolve } from 'path';

import { CAMERA_NAME_MAX_LENGTH, normaliseCameraName } from '../lib/camera-name';
import { cameraWireName, type ChoosableCamera } from '../lib/camera-choice';
import {
  faceCameraIntegrity,
  noteCameraOpened,
  resetCaptureCameras,
  uploadCamera,
  uploadCameraRole,
} from '../lib/capture-cameras';
import { submittedIntegrity } from '../store/submit';
import { buildLivenessIntegrity } from '../liveness/integritySignals';
import { createVerificationApi } from '../services/api';

// ─── Which camera took each capture ──────────────────────────────────────────
//
// Each live capture names its camera (`camera` on the upload), a file never
// does, and the face check's camera rides `integrity.camera` without a
// `suspect` claim. Never a person's name or a device id. Mirrors the web and
// Flutter SDKs. Synthetic values only.

const cam = (position: string, type: string, localizedName = ''): ChoosableCamera => ({ id: `${position}-${type}`, position, type, localizedName });

// The shared cases (sdk-flutter/test/camera_name_vectors.json) exist only in
// the monorepo; the public mirror skips them (see userTokenVectors.test.ts).
const VECTORS = resolve(__dirname, '../../../sdk-flutter/test/camera_name_vectors.json');
const HAS_VECTORS = existsSync(VECTORS);
const vectors: { cases: Array<{ raw: unknown; name: string | null }> } = HAS_VECTORS
  ? JSON.parse(readFileSync(VECTORS, 'utf8'))
  : { cases: [] };

(HAS_VECTORS ? describe : describe.skip)('normaliseCameraName (shared vectors)', () => {
  it.each(HAS_VECTORS ? vectors.cases.map((c) => [c.raw, c.name]) : [['', null]])('reads %j as %j', (raw, name) => {
    expect(normaliseCameraName(raw)).toBe(name);
  });
});

describe('normaliseCameraName', () => {
  it('never keeps the owner of a phone used as a camera', () => {
    expect(normaliseCameraName("Alex Jordan's Pixel 8 Camera")).toBe('Pixel 8 Camera');
    expect(normaliseCameraName('iPhone de Alex Jordan')).toBe('iPhone Camera');
  });

  it('keeps at most the longest name allowed', () => {
    expect(normaliseCameraName('x'.repeat(500))).toHaveLength(CAMERA_NAME_MAX_LENGTH);
  });
});

describe('cameraWireName', () => {
  it('names a phone camera in the list’s English words, whatever the screen’s language', () => {
    expect(cameraWireName(cam('back', 'wide-angle'))).toBe('Back camera');
    expect(cameraWireName(cam('back', 'ultra-wide-angle'))).toBe('Back ultra wide camera');
    expect(cameraWireName(cam('back', 'triple'))).toBe('Back triple camera');
    expect(cameraWireName(cam('front', 'true-depth'))).toBe('Front camera');
  });

  it('names an external camera by its own name, normalised, else in words', () => {
    expect(cameraWireName(cam('external', 'external', "Alex Jordan's Webcam (046d:085e)"))).toBe('Webcam');
    expect(cameraWireName(cam('external', 'external'))).toBe('External camera');
  });

  it('is null without a camera', () => {
    expect(cameraWireName(undefined)).toBeNull();
    expect(cameraWireName(undefined, true)).toBeNull();
  });

  it('keeps the name iOS gives a camera, casing and all, where the system names its cameras', () => {
    expect(cameraWireName(cam('back', 'triple', 'Back Triple Camera'), true)).toBe('Back Triple Camera');
    expect(cameraWireName(cam('front', 'wide-angle', 'Front Camera'), true)).toBe('Front Camera');
    expect(cameraWireName(cam('front', 'true-depth', 'Front TrueDepth Camera'), true)).toBe('Front TrueDepth Camera');
  });

  it('still never keeps an owner or a device id from a system name', () => {
    expect(cameraWireName(cam('external', 'external', "Alex Jordan's Webcam (046d:085e)"), true)).toBe('Webcam');
    expect(cameraWireName(cam('external', 'external', 'iPhone de Alex Jordan'), true)).toBe('iPhone Camera');
  });

  it('falls back to the list’s words when the system gives no usable name', () => {
    expect(cameraWireName(cam('back', 'triple', '   '), true)).toBe('Back triple camera');
    expect(cameraWireName(cam('back', 'triple', '(0)'), true)).toBe('Back triple camera');
  });

  it('uses the list’s words, not the system name, where the system names no camera (Android)', () => {
    expect(cameraWireName(cam('back', 'triple', 'Back Triple Camera'))).toBe('Back triple camera');
  });
});

describe('uploadCameraRole', () => {
  it('names the front camera for the selfie, its recording and depth map, and the silent frames', () => {
    for (const type of ['selfie', 'liveness_video', 'liveness_depth', 'silent_capture'] as const) {
      expect(uploadCameraRole(type)).toBe('face');
    }
  });

  it('names the document camera for the scan recordings, and a photo only when the camera took it', () => {
    expect(uploadCameraRole('document_front_video')).toBe('document');
    expect(uploadCameraRole('document_front', { capture: 'camera' })).toBe('document');
    expect(uploadCameraRole('address_photo', { capture: 'camera' })).toBe('document');
    expect(uploadCameraRole('proof_of_address', { capture: 'upload' })).toBeNull();
    expect(uploadCameraRole('supporting_document')).toBeNull();
  });

  it('never names a camera for a Sandbox sample', () => {
    expect(uploadCameraRole('document_front', { capture: 'camera', sampleId: 'sample_1' })).toBeNull();
  });
});

describe('faceCameraIntegrity', () => {
  it('carries the camera used and the one expected, never a suspect claim', () => {
    const block = faceCameraIntegrity('Front camera', 'Front camera');
    expect(block).toEqual({ signals: [], label: 'Front camera', expected: 'Front camera' });
    expect(block).not.toHaveProperty('suspect');
  });

  it('is null when no camera is known', () => {
    expect(faceCameraIntegrity(null, undefined)).toBeNull();
  });

  it('rides beside the liveness claim at submit', () => {
    const camera = faceCameraIntegrity('Front camera', 'Front camera')!;
    const sent = submittedIntegrity({ liveness: buildLivenessIntegrity('gestures', 0, null), camera }, undefined);
    expect(sent?.camera).toEqual(camera);
    expect(sent?.liveness?.mode).toBe('gestures');
  });
});

describe('the upload form', () => {
  const realFetch = globalThis.fetch;
  const realXhr = (globalThis as { XMLHttpRequest?: unknown }).XMLHttpRequest;
  const jpeg = { uri: 'file:///a.jpg', type: 'image/jpeg' };

  beforeEach(() => {
    resetCaptureCameras();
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

  async function sentForm(run: (api: ReturnType<typeof createVerificationApi>) => Promise<unknown>): Promise<FormData> {
    const fetchMock = jest.fn(async () => new Response(JSON.stringify({ mediaId: 'm1' }), { status: 200 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    await run(createVerificationApi('https://api.example', 'pk_test_x'));
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    return calls.find(([url]) => url.endsWith('/api/v1/upload'))![1].body as FormData;
  }

  it('names each capture by its own role, whichever camera opened last', async () => {
    noteCameraOpened('document', 'Back camera');
    noteCameraOpened('face', 'Front camera');
    expect((await sentForm((api) => api.upload(jpeg, 'document_front', { capture: 'camera' }))).get('camera')).toBe('Back camera');
    expect((await sentForm((api) => api.upload(jpeg, 'selfie'))).get('camera')).toBe('Front camera');
  });

  it('names no camera for a file the person picked', async () => {
    noteCameraOpened('document', 'Back camera');
    expect((await sentForm((api) => api.upload(jpeg, 'proof_of_address', { capture: 'upload' }))).get('camera')).toBeNull();
    expect(uploadCamera('proof_of_address', { capture: 'upload' })).toBeUndefined();
  });
});

describe('where each camera is noted', () => {
  const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

  it('the face check, the silent frame, and both document cameras', () => {
    expect(read('screens/LivenessStep.tsx')).toContain("useNoteCamera('face', device)");
    expect(read('screens/LivenessStep.tsx')).toContain('faceCameraIntegrity(cameraWireName(device, SYSTEM_NAMES_CAMERAS), cameraWireName(expectedFace, SYSTEM_NAMES_CAMERAS))');
    // The Face ID camera is the phone's own front camera, so it is its own expected one.
    expect(read('screens/LivenessStep.tsx')).toContain("const expectedFace = device?.position === 'front' ? device : frontCamera;");
    // iOS names its cameras; Android (CameraX) does not.
    expect(read('components/viewfinder/useNoteCamera.ts')).toContain("export const SYSTEM_NAMES_CAMERAS = Platform.OS === 'ios';");
    expect(read('components/viewfinder/useNoteCamera.ts')).toContain('cameraWireName(device, SYSTEM_NAMES_CAMERAS)');
    expect(read('screens/document/SilentFrontCapture.tsx')).toContain("useNoteCamera('face', device)");
    expect(read('components/CameraViewfinder.tsx')).toContain("useNoteCamera('document', device)");
    expect(read('components/viewfinder/PhotoViewfinder.tsx')).toContain("useNoteCamera('document', device)");
  });
});
