// A submission tries the session once more.
//
// The session starts at mount and the flow carries on if that fails. A
// business application that verifies its applicant was then refused at the
// very last step (409 applicant_session_required, user report 2026-11-28). The
// submit now tries once more, and where the flow cannot go on without one it
// says so before anything is sent. Mirrors the Flutter SDK's
// submit_session_retry_test.dart.

jest.mock('../presence/fs', () => ({ readJsonFile: () => ({}), writeJsonFile: () => undefined }));
jest.mock('../services/fingerprint-sources', () => ({
  ...jest.requireActual('../services/fingerprint-sources'),
  persistentDeviceId: async () => 'dev_ref_1',
}));
jest.mock('../services/deviceMetadata', () => ({
  ...jest.requireActual('../services/deviceMetadata'),
  collectDeviceMetadata: () => ({ platform: 'ios' }),
}));

const fakeApi = {
  failingStarts: 0,
  starts: 0,
  submitted: null as Record<string, unknown> | null,
  startSession: jest.fn(async () => {
    fakeApi.starts += 1;
    if (fakeApi.starts <= fakeApi.failingStarts) {
      const { VerificationApiError } = jest.requireActual('../services/api');
      throw new VerificationApiError('internal error', 500, 'internal_error');
    }
    return { sessionId: 'hs_retry', resumed: false };
  }),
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
import { mapToVerificationError } from '../services/errors';
import type { ResolvedVerificationConfig } from '../types/config';

// The progress watcher's debounced save is not what these tests are about.
jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });

const settle = () => new Promise((resolve) => setImmediate(resolve));

function reset(failingStarts: number) {
  fakeApi.failingStarts = failingStarts;
  fakeApi.starts = 0;
  fakeApi.submitted = null;
  fakeApi.verify.mockClear();
}

describe('a submission and its session', () => {
  it('starts a session that failed at mount before the submission names it', async () => {
    reset(1);
    const store = createVerificationStore({
      apiKey: 'pk_test_retry',
      country: 'NG',
      deviceIntelligence: false,
      metadata: {},
    } as unknown as ResolvedVerificationConfig);
    // Let the mount's start fail.
    await settle();
    expect(fakeApi.starts).toBe(1);
    expect(store.getState().sessionId).toBeNull();

    store.setState({ selectedIdType: 'bvn' as never, idNumber: '22222222222' });
    await store.getState().submitAsync();
    expect(fakeApi.starts).toBe(2);
    expect(fakeApi.submitted?.['sessionId']).toBe('hs_retry');
    expect(store.getState().sessionId).toBe('hs_retry');
  });

  it('says so plainly, and sends nothing, when a business application that verifies its applicant has no session', async () => {
    reset(99);
    const store = createVerificationStore({
      apiKey: 'pk_test_business',
      deviceIntelligence: false,
      subjectType: 'business',
      business: { country: 'NG', applicant: { verification: true } },
      metadata: {},
    } as unknown as ResolvedVerificationConfig);
    await settle();

    const err = await store.getState().submitAsync().catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'session_unavailable' });
    expect(fakeApi.verify).not.toHaveBeenCalled();
    expect(store.getState().isLoading).toBe(false);
    // The submission-error screen shows the reason in the person's words.
    expect(mapToVerificationError(err, 'verify')).toMatchObject({
      code: 'network_error',
      message: 'We could not start your verification. Check your connection and try again.',
    });
  });

  it('submits without a session, as before, when the flow does not need one', async () => {
    reset(99);
    const store = createVerificationStore({
      apiKey: 'pk_test_individual',
      country: 'NG',
      deviceIntelligence: false,
      metadata: {},
    } as unknown as ResolvedVerificationConfig);
    await settle();

    store.setState({ selectedIdType: 'bvn' as never, idNumber: '22222222222' });
    await store.getState().submitAsync();
    expect(fakeApi.verify).toHaveBeenCalledTimes(1);
    expect(fakeApi.submitted?.['sessionId']).toBeUndefined();
  });
});
