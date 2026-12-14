import { createVerificationApi } from '../services/api';
import { ENGINE_FETCH_TIMEOUT_MS, answerFromSendError } from '../services/contactEngineApi';
import { describeSendError } from '../services/contactErrors';

// ─── A stalled engine call ends (review M5-SEC-05) ───────────────────────────
//
// React Native's fetch has no default timeout. A resend on flaky cellular that
// never settles kept the driver's in-flight count above zero for good: the
// control stayed busy, the poller kept skipping, and the network alert never
// came because the transport path was never reached. Each engine call now
// aborts after 15 s, which reads as "nothing came back" (a transport failure,
// so the same id is retried once), and its timer is cleared once it answers.
// The abort is thrown as the TypeError a dropped connection throws, so a
// timed-out first send keeps 4.5.0's network wording, not the generic one.

const BASE = 'https://kyc.example';

/** A fetch that never answers, but honours its abort signal like the platform's. */
function stallingFetch(): jest.Mock {
  const fn = jest.fn(
    (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      }),
  );
  global.fetch = fn as unknown as typeof fetch;
  return fn;
}

const settled = async (p: Promise<unknown>): Promise<{ done: boolean; error?: unknown }> => {
  const state: { done: boolean; error?: unknown } = { done: false };
  p.then(
    () => (state.done = true),
    (error: unknown) => Object.assign(state, { done: true, error }),
  );
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  return state;
};

const sendBody = { channel: 'phone' as const, destination: '+2348012345678', codeLength: 6, via: 'sms' as const };

describe('engine call timeout', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('is about 15 s', () => {
    expect(ENGINE_FETCH_TIMEOUT_MS).toBe(15_000);
  });

  it('a stalled resend rejects after the timeout, as a transport failure', async () => {
    stallingFetch();
    const api = createVerificationApi(BASE, 'pk_test_x');
    const call = api.contactResend({ challengeId: 'c1', clientRequestId: 'req_12345678' });
    jest.advanceTimersByTime(ENGINE_FETCH_TIMEOUT_MS - 1);
    expect((await settled(call)).done).toBe(false);
    jest.advanceTimersByTime(1);
    const result = await settled(call);
    expect(result.done).toBe(true);
    expect(result.error).toBeInstanceOf(TypeError);
  });

  it('a stalled status poll rejects after the timeout', async () => {
    stallingFetch();
    const api = createVerificationApi(BASE, 'pk_test_x');
    const call = api.contactChallengeStatus('c1', 's');
    jest.advanceTimersByTime(ENGINE_FETCH_TIMEOUT_MS);
    expect((await settled(call)).done).toBe(true);
  });

  it('a slow first send is never cut off: /contact/send keeps 4.5.0, no deadline (decision 1)', async () => {
    // Legacy and engine alike: an abort here showed a network error for a paid
    // SMS that went out, and invited a second one (M5-QA2-01, M5-SEC-11).
    const fetchMock = stallingFetch();
    const api = createVerificationApi(BASE, 'pk_test_x');
    const call = api.contactSendTimed(sendBody);
    jest.advanceTimersByTime(ENGINE_FETCH_TIMEOUT_MS * 4);
    expect((await settled(call)).done).toBe(false);
    expect((fetchMock.mock.calls[0] as [string, RequestInit])[1].signal).toBeUndefined();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('a send that got no answer still reads as no answer, in 4.5.0 words', () => {
    const dropped = new TypeError('Network request failed');
    expect(answerFromSendError(dropped, 0).kind).toBe('transport');
    expect(describeSendError(dropped)).toBe('Network error. Check your connection and try again.');
  });

  it('clears its timer once Core answers', async () => {
    global.fetch = jest.fn(async () => new Response(JSON.stringify({ challengeId: 'c1' }), { status: 200 })) as unknown as typeof fetch;
    const api = createVerificationApi(BASE, 'pk_test_x');
    await api.contactResend({ challengeId: 'c1', clientRequestId: 'req_12345678' });
    await api.contactSendTimed(sendBody);
    expect(jest.getTimerCount()).toBe(0);
  });
});
