// A submission signs the document photos this app's camera took, beside the
// face capture, in one proof over the files the request carries. A document
// picked from the gallery has no hash (the upload hook hashes only camera
// photos) and is never signed. Synthetic values only.

jest.mock('../presence/fs', () => ({ readJsonFile: () => ({}), writeJsonFile: () => undefined }));
jest.mock('../services/fingerprint-sources', () => ({
  ...jest.requireActual('../services/fingerprint-sources'),
  persistentDeviceId: async () => 'dev_ref_1',
}));
jest.mock('../services/deviceMetadata', () => ({
  ...jest.requireActual('../services/deviceMetadata'),
  collectDeviceMetadata: () => ({ platform: 'ios' }),
}));

const proofs: Array<{ media: Record<string, string>; files?: Array<{ mediaId: string; sha256: string }> }> = [];
jest.mock('../liveness/signedCapture', () => {
  const actual = jest.requireActual('../liveness/signedCapture');
  return {
    ...actual,
    /** Signs whatever it is given, recording what it was asked to sign. */
    makeCaptureProof: jest.fn(async (input: { media: Record<string, string>; files?: Array<{ mediaId: string; sha256: string }> }) => {
      proofs.push({ media: input.media, files: input.files });
      return { media: input.media, files: input.files, attestation: { platform: 'ios', kind: 'app_attest', challengeId: 'c1', keyId: 'k', assertion: 'a' } };
    }),
  };
});

const fakeApi = {
  submitted: null as Record<string, unknown> | null,
  startSession: jest.fn(async () => ({ sessionId: 'hs_signed', resumed: false })),
  verify: jest.fn(async (request: Record<string, unknown>) => {
    fakeApi.submitted = request;
    return { verificationId: 'ver_1', status: 'pending' };
  }),
  saveProgress: jest.fn(async () => undefined),
};

jest.mock('../services/api', () => ({
  ...jest.requireActual('../services/api'),
  createVerificationApi: () => fakeApi,
}));

import { createVerificationStore } from '../store/verificationStore';
import type { ResolvedVerificationConfig } from '../types/config';

jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
const settle = () => new Promise((resolve) => setImmediate(resolve));

const SELFIE = 'a'.repeat(64);
const FRONT = 'e'.repeat(64);

it("signs the camera's document photo with the face capture, and never the photo picked from the gallery", async () => {
  const store = createVerificationStore({
    apiKey: 'pk_test_signed',
    country: 'NG',
    deviceIntelligence: false,
    metadata: {},
  } as unknown as ResolvedVerificationConfig);
  await settle();
  store.setState({
    selectedIdType: 'nin' as never,
    idNumber: '12345678901',
    mediaIds: { selfie: 'med_selfie', documentFront: 'med_front', documentBack: 'med_back' },
    // The back was picked from the gallery: the upload hook never hashed it.
    uploadSha256: { med_selfie: SELFIE, med_front: FRONT },
  });
  await store.getState().submitAsync();

  expect(proofs).toEqual([{ media: { selfie: SELFIE }, files: [{ mediaId: 'med_front', sha256: FRONT }] }]);
  const device = (fakeApi.submitted?.['metadata'] as { device?: { integrity?: { captureProof?: unknown } } }).device;
  expect(device?.integrity?.captureProof).toMatchObject({ media: { selfie: SELFIE }, files: [{ mediaId: 'med_front', sha256: FRONT }] });
});
