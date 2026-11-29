// ─── A repeat the workflow refuses ────────────────────────────────────────────
//
// A workflow can refuse a second verification for someone already verified on
// it. /session/start and /verify then answer 409 { error: 'already_verified' |
// 'verification_pending', message, verificationId, status }. Parallel to
// session_cancelled: the flow stops on a terminal screen at once, never walks
// the applicant through capture, never offers Try again, and tells the app
// once through onError with the earlier verification's id.

jest.mock('../presence/fs', () => ({ readJsonFile: () => ({}), writeJsonFile: () => undefined }));
jest.mock('../services/fingerprint-sources', () => ({
  ...jest.requireActual('../services/fingerprint-sources'),
  persistentDeviceId: async () => 'dev_ref_1',
}));
jest.mock('../services/deviceMetadata', () => ({
  ...jest.requireActual('../services/deviceMetadata'),
  collectDeviceMetadata: () => ({ platform: 'ios' }),
}));

// The report hook, run without a renderer: one ref for the mounted component,
// and each effect run at once (as a commit would).
const mockRef: { current: unknown } = { current: undefined };
jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useRef: (initial: unknown) => {
    if (mockRef.current === undefined) mockRef.current = { current: initial };
    return mockRef.current;
  },
  useEffect: (effect: () => void) => effect(),
}));

import { VerificationApiError } from '../services/api';
import { mapToVerificationError, repeatRefusalError } from '../services/errors';
import { recoveryStepFor } from '../lib/submit-recovery';
import { cancelledRefusalOf, shouldStopOnSessionStartFailure } from '../lib/session-cancelled';
import { declinedRefusalOf } from '../lib/session-declined';
import {
  DEFAULT_REPEAT_REFUSAL_MESSAGES,
  REPEAT_REFUSAL_TITLES,
  repeatRefusalOf,
  repeatRefusalScreenCopy,
} from '../lib/repeat-refusal';
import { createVerificationStore } from '../store/verificationStore';
import { startAttemptSession } from '../store/session';
import { endsOnTerminalScreen } from '../store/submit-refusal';
import { useReportRepeatRefusal } from '../components/flow/useReportRepeatRefusal';
import { VerificationError } from '../types/verification';
import type { ResolvedVerificationConfig, VerificationStep } from '../types/config';

// The store and the journey log start timers of their own; fake them so none
// outlives the test. Microtasks and setImmediate stay real: the fetch Response
// is read through them.
beforeAll(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] }));
afterAll(() => jest.useRealTimers());

const VERIFIED_MESSAGE = "You're already verified. There's nothing more to do.";
const PENDING_MESSAGE = "Your verification is still being checked. You'll hear back soon.";

const verifiedBody = {
  error: 'already_verified',
  message: VERIFIED_MESSAGE,
  verificationId: 'ver_123',
  status: 'approved',
};
const pendingBody = {
  error: 'verification_pending',
  message: PENDING_MESSAGE,
  verificationId: 'ver_456',
  status: 'in_review',
};

const refusal = (body: Record<string, unknown>) =>
  new VerificationApiError(String(body.message ?? body.error), 409, String(body.error), body);

describe('repeatRefusalOf', () => {
  it('reads the code, the server message and the earlier verification', () => {
    expect(repeatRefusalOf(refusal(verifiedBody))).toEqual({
      code: 'already_verified',
      message: VERIFIED_MESSAGE,
      verificationId: 'ver_123',
    });
    expect(repeatRefusalOf(refusal(pendingBody))).toEqual({
      code: 'verification_pending',
      message: PENDING_MESSAGE,
      verificationId: 'ver_456',
    });
  });

  it('keeps a missing or blank message and id as null', () => {
    expect(repeatRefusalOf(refusal({ error: 'already_verified', message: '  ' }))).toEqual({
      code: 'already_verified',
      message: null,
      verificationId: null,
    });
    expect(repeatRefusalOf({ code: 'verification_pending', body: null })).toEqual({
      code: 'verification_pending',
      message: null,
      verificationId: null,
    });
  });

  it('ignores every other failure, and the other refusals ignore it', () => {
    expect(repeatRefusalOf(new VerificationApiError('c', 409, 'session_cancelled'))).toBeNull();
    expect(repeatRefusalOf(new VerificationApiError('d', 409, 'session_declined'))).toBeNull();
    expect(repeatRefusalOf(new VerificationApiError('used', 409, 'handoff_session_used'))).toBeNull();
    expect(repeatRefusalOf(new VerificationApiError('x', 500))).toBeNull();
    expect(repeatRefusalOf(new TypeError('Network request failed'))).toBeNull();
    expect(repeatRefusalOf(null)).toBeNull();
    expect(cancelledRefusalOf(refusal(verifiedBody))).toBeNull();
    expect(declinedRefusalOf(refusal(pendingBody))).toBeNull();
  });
});

describe('the repeat screen copy', () => {
  it('already verified: success tone, its title, words that add to the title', () => {
    expect(repeatRefusalScreenCopy(repeatRefusalOf(refusal(verifiedBody))!)).toEqual({
      title: "You're already verified",
      body: "You've already completed this verification. There's nothing more to do.",
      tone: 'success',
    });
  });

  it('still being checked: neutral tone, its title, the SDK description', () => {
    expect(repeatRefusalScreenCopy(repeatRefusalOf(refusal(pendingBody))!)).toEqual({
      title: "We're still checking your details",
      body: "Your earlier verification is still being checked, so there's no need to start again.",
      tone: 'neutral',
    });
  });

  it('never repeats the server sentence on the screen (it goes to onError)', () => {
    expect(repeatRefusalScreenCopy(repeatRefusalOf(refusal(verifiedBody))!).body).not.toBe(VERIFIED_MESSAGE);
    expect(repeatRefusalScreenCopy({ code: 'verification_pending', message: null, verificationId: null }).body).toBe(
      "Your earlier verification is still being checked, so there's no need to start again.",
    );
  });

  it('never carries an em dash or a try again', () => {
    for (const text of [...Object.values(REPEAT_REFUSAL_TITLES), ...Object.values(DEFAULT_REPEAT_REFUSAL_MESSAGES)]) {
      expect(text).not.toMatch(/—/);
      expect(text).not.toMatch(/try again/i);
    }
  });
});

describe('the error reported to the app', () => {
  it('maps each refusal to its own code with the verification id, in either context', () => {
    for (const context of ['verify', 'upload'] as const) {
      const verified = mapToVerificationError(refusal(verifiedBody), context);
      expect(verified.code).toBe('already_verified');
      expect(verified.message).toBe(VERIFIED_MESSAGE);
      expect(verified.details).toEqual({ verificationId: 'ver_123' });
      const pending = mapToVerificationError(refusal(pendingBody), context);
      expect(pending.code).toBe('verification_pending');
      expect(pending.details).toEqual({ verificationId: 'ver_456' });
    }
  });

  it('leaves details out when the server named no verification', () => {
    const e = repeatRefusalError({ code: 'already_verified', message: null, verificationId: null });
    expect(e).toBeInstanceOf(VerificationError);
    expect(e.details).toBeUndefined();
    expect(e.message).toBe(DEFAULT_REPEAT_REFUSAL_MESSAGES.already_verified);
  });

  it('offers no Go back', () => {
    const order: VerificationStep[] = ['consent', 'id-type', 'id-input', 'liveness', 'submitted'];
    expect(recoveryStepFor('already_verified', order)).toBeNull();
    expect(recoveryStepFor('verification_pending', order)).toBeNull();
  });
});

describe('useReportRepeatRefusal', () => {
  beforeEach(() => {
    mockRef.current = undefined;
  });

  it('fires onError once, with the code and the verification id', () => {
    const onError = jest.fn();
    useReportRepeatRefusal(null, onError);
    expect(onError).not.toHaveBeenCalled();
    const marked = repeatRefusalOf(refusal(verifiedBody));
    useReportRepeatRefusal(marked, onError);
    useReportRepeatRefusal(marked, onError);
    expect(onError).toHaveBeenCalledTimes(1);
    const error = onError.mock.calls[0]![0] as VerificationError;
    expect(error.code).toBe('already_verified');
    expect(error.details?.verificationId).toBe('ver_123');
  });

  it('a handler that throws never escapes', () => {
    const onError = jest.fn(() => {
      throw new Error('host bug');
    });
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(() => useReportRepeatRefusal(repeatRefusalOf(refusal(pendingBody)), onError)).not.toThrow();
    warn.mockRestore();
  });
});

describe('the flow', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  function answer(status: number, body: Record<string, unknown>): jest.Mock {
    const mock = jest.fn(async () => new Response(JSON.stringify(body), { status }));
    global.fetch = mock as unknown as typeof fetch;
    return mock;
  }

  let keySeq = 0;
  function makeStore() {
    // A key per store: concurrent session starts are shared by key.
    keySeq += 1;
    return createVerificationStore({
      apiKey: `pk_test_repeat${keySeq}`,
      country: 'NG',
      metadata: {},
      userId: 'cus_1',
    } as unknown as ResolvedVerificationConfig);
  }

  async function settle(): Promise<void> {
    for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve));
  }

  it('a session start refused as already verified stops the flow', async () => {
    expect(shouldStopOnSessionStartFailure(refusal(verifiedBody))).toBe(true);
    expect(shouldStopOnSessionStartFailure(refusal(pendingBody))).toBe(true);
    const store = makeStore();
    const fetchMock = answer(409, verifiedBody);
    startAttemptSession(store);
    await settle();
    expect(fetchMock.mock.calls[0]![0]).toMatch(/\/session\/start$/);
    expect(store.getState().repeatRefused).toEqual({
      code: 'already_verified',
      message: VERIFIED_MESSAGE,
      verificationId: 'ver_123',
    });
    expect(store.getState().cancelled).toBeNull();
    expect(store.getState().sessionId).toBeNull();
  });

  it('every other start failure stays best-effort', async () => {
    const store = makeStore();
    answer(500, { error: 'internal_error' });
    startAttemptSession(store);
    await settle();
    expect(store.getState().repeatRefused).toBeNull();
    expect(store.getState().cancelled).toBeNull();
  });

  it('a submission refused as still being checked ends on the screen, not the error', async () => {
    const store = makeStore();
    answer(409, pendingBody);
    const err = await store
      .getState()
      .api.verify({} as never)
      .catch((e: unknown) => e);
    expect(endsOnTerminalScreen(store.getState(), err)).toBe(true);
    expect(store.getState().repeatRefused).toEqual({
      code: 'verification_pending',
      message: PENDING_MESSAGE,
      verificationId: 'ver_456',
    });
  });

  it('a submission failure of any other kind is left to the error screen', () => {
    const store = makeStore();
    expect(endsOnTerminalScreen(store.getState(), new VerificationApiError('x', 500))).toBe(false);
    expect(store.getState().repeatRefused).toBeNull();
  });

  it('the first end wins: a cancelled or declined run is not reworded, and vice versa', () => {
    const repeat = repeatRefusalOf(refusal(verifiedBody))!;

    const cancelledFirst = makeStore();
    cancelledFirst.getState().markCancelled('Cancelled.');
    cancelledFirst.getState().markRepeatRefused(repeat);
    expect(cancelledFirst.getState().repeatRefused).toBeNull();

    const declinedFirst = makeStore();
    declinedFirst.getState().markDeclined({ message: null, reasonCode: null });
    declinedFirst.getState().markRepeatRefused(repeat);
    expect(declinedFirst.getState().repeatRefused).toBeNull();

    const repeatFirst = makeStore();
    repeatFirst.getState().markRepeatRefused(repeat);
    repeatFirst.getState().markCancelled('Cancelled.');
    repeatFirst.getState().markDeclined({ message: null, reasonCode: null });
    repeatFirst.getState().markRepeatRefused({ code: 'verification_pending', message: null, verificationId: null });
    expect(repeatFirst.getState().repeatRefused).toEqual(repeat);
    expect(repeatFirst.getState().cancelled).toBeNull();
    expect(repeatFirst.getState().declined).toBeNull();
  });

  it('a new run clears the refusal', () => {
    const store = makeStore();
    store.getState().markRepeatRefused(repeatRefusalOf(refusal(verifiedBody))!);
    store.getState().reset();
    expect(store.getState().repeatRefused).toBeNull();
  });
});
