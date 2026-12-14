import { VerificationApiError, createVerificationApi } from '../services/api';
import { answerFromSendError } from '../services/contactEngineApi';

// ─── The engine calls on the wire ─────────────────────────────────────────────
//
// `contactSendTimed` must be `contactSend` byte for byte on the wire (the
// flag-off path depends on it), every refusal must reach `onRefusal` (the
// declined screen depends on it), and resend and status answer refusals
// instead of throwing them. Stalled calls: contactEngineTimeout.test.ts.
// api.ts is imported first on purpose: it and
// contactEngineApi.ts import each other, and this pins that loading in that
// order works.

const BASE = 'https://kyc.example';

type FetchArgs = [string, RequestInit];

function mockFetch(status: number, body: unknown, headers: Record<string, string> = {}): jest.Mock {
  const fn = jest.fn(async () => new Response(body === null ? '' : JSON.stringify(body), { status, headers }));
  global.fetch = fn as unknown as typeof fetch;
  return fn;
}

const sendBody = {
  channel: 'phone' as const,
  destination: '+2348012345678',
  codeLength: 6,
  sessionId: 'sess_1',
  country: 'NG',
  via: 'sms' as const,
};

describe('contactSendTimed', () => {
  it('sends exactly what contactSend sends', async () => {
    const api = createVerificationApi(BASE, 'pk_test_x');
    const fn = mockFetch(200, { challengeId: 'c1', expiresAt: '2026-11-17T10:10:00.000Z' });
    await api.contactSend(sendBody);
    await api.contactSendTimed(sendBody);
    const [a, b] = fn.mock.calls as unknown as FetchArgs[];
    // Same URL, method, body and headers, and no abort signal: the send keeps
    // 4.5.0's behaviour, no deadline (round 3 decision 1, review M5-QA2-01).
    expect(b).toEqual(a);
    expect(b![1].signal).toBeUndefined();
    expect(a![0]).toBe(`${BASE}/api/v1/contact/send`);
  });

  it('returns the body with the Date header and the receipt time', async () => {
    const api = createVerificationApi(BASE, 'pk_test_x');
    mockFetch(200, { challengeId: 'c1', delivery: { status: 'pending' } }, { Date: 'Tue, 17 Nov 2026 10:00:20 GMT' });
    const res = await api.contactSendTimed(sendBody);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ challengeId: 'c1', delivery: { status: 'pending' } });
    expect(res.clock.date).toBe('Tue, 17 Nov 2026 10:00:20 GMT');
    expect(typeof res.clock.receivedAtMs).toBe('number');
  });

  it('throws the same refusal contactSend throws, tells onRefusal, and keeps its clock', async () => {
    const onRefusal = jest.fn();
    const api = createVerificationApi(BASE, 'pk_test_x', { onRefusal });
    const body = { error: 'send_failed', challengeId: 'c1', delivery: { status: 'failed' } };
    mockFetch(502, body, { date: 'Tue, 17 Nov 2026 10:00:20 GMT' });
    const err = await api.contactSendTimed(sendBody).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(VerificationApiError);
    expect(onRefusal).toHaveBeenCalledWith(err);
    const answer = answerFromSendError(err, 0);
    expect(answer).toMatchObject({ kind: 'http', status: 502, body, clock: { date: 'Tue, 17 Nov 2026 10:00:20 GMT' } });
  });

  it('a send that got no answer reads as transport', () => {
    expect(answerFromSendError(new TypeError('Network request failed'), 5).kind).toBe('transport');
  });
});

describe('contactResend and contactChallengeStatus', () => {
  it('posts the challenge, session and request id to /contact/resend with the SDK headers', async () => {
    const api = createVerificationApi(BASE, 'pk_test_x');
    const fn = mockFetch(200, { challengeId: 'c1', delivery: { status: 'accepted' } });
    const answer = await api.contactResend({ challengeId: 'c1', sessionId: 's', clientRequestId: 'req_12345678' });
    const [url, init] = fn.mock.calls[0] as unknown as FetchArgs;
    expect(url).toBe(`${BASE}/api/v1/contact/resend`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ challengeId: 'c1', sessionId: 's', clientRequestId: 'req_12345678' });
    expect(init.headers).toMatchObject({ Authorization: 'Bearer pk_test_x', 'Content-Type': 'application/json' });
    expect((init.headers as Record<string, string>)['X-SDK-Version']).toBeDefined();
    expect(answer).toMatchObject({ kind: 'http', status: 200, error: null });
  });

  it('answers a refusal instead of throwing, with Retry-After read case-insensitively', async () => {
    const onRefusal = jest.fn();
    const api = createVerificationApi(BASE, 'pk_test_x', { onRefusal });
    mockFetch(503, { error: 'engine_unavailable', message: 'Back soon.' }, { 'RETRY-AFTER': '5' });
    const answer = await api.contactResend({ challengeId: 'c1', clientRequestId: 'req_12345678' });
    expect(answer).toMatchObject({ kind: 'http', status: 503, body: { error: 'engine_unavailable', message: 'Back soon.' } });
    expect(answer.clock.retryAfter).toBe('5');
    expect(answer.kind === 'http' && answer.error).toBeInstanceOf(VerificationApiError);
    expect(onRefusal).toHaveBeenCalledTimes(1);
  });

  it('a gateway 500 with no body answers with an empty body (no error code)', async () => {
    const api = createVerificationApi(BASE, 'pk_test_x');
    mockFetch(500, null);
    const answer = await api.contactResend({ challengeId: 'c1', clientRequestId: 'req_12345678' });
    expect(answer).toMatchObject({ kind: 'http', status: 500, body: {} });
  });

  it('polls GET /contact/challenges with the id encoded and the session in the query', async () => {
    const api = createVerificationApi(BASE, 'pk_test_x');
    const fn = mockFetch(200, { challengeId: 'chal/x', delivery: { status: 'pending' } });
    await api.contactChallengeStatus('chal/x', 's');
    await api.contactChallengeStatus('chal/x');
    const urls = (fn.mock.calls as unknown as FetchArgs[]).map((c) => c[0]);
    expect(urls).toEqual([
      `${BASE}/api/v1/contact/challenges/chal%2Fx?sessionId=s`,
      `${BASE}/api/v1/contact/challenges/chal%2Fx`,
    ]);
    expect((fn.mock.calls[0] as unknown as FetchArgs)[1].method).toBeUndefined();
  });

  it('carries a sessionless code\'s bearer in X-Toden-Challenge-Token on a status read, never in the URL', async () => {
    const api = createVerificationApi(BASE, 'pk_test_x');
    const fn = mockFetch(200, { challengeId: 'c1', delivery: { status: 'pending' } });
    await api.contactChallengeStatus('c1', undefined, 'rt_Q2hhbGxlbmdlQmVhcmVyMDE');
    await api.contactChallengeStatus('c1', 's');
    const [url, init] = fn.mock.calls[0] as unknown as FetchArgs;
    const plain = (fn.mock.calls[1] as unknown as FetchArgs)[1];
    expect(url).toBe(`${BASE}/api/v1/contact/challenges/c1`);
    expect(init.headers).toMatchObject({ Authorization: 'Bearer pk_test_x', 'X-Toden-Challenge-Token': 'rt_Q2hhbGxlbmdlQmVhcmVyMDE' });
    expect(plain.headers).not.toHaveProperty('X-Toden-Challenge-Token');
  });

  it('posts a sessionless code\'s bearer and length in the resend body, with switchTo', async () => {
    const api = createVerificationApi(BASE, 'pk_test_x');
    const fn = mockFetch(200, { challengeId: 'c1', delivery: { status: 'pending' } });
    const body = { challengeId: 'c1', clientRequestId: 'req_12345678', switchTo: 'sms' as const, resendToken: 'rt_Q2hhbGxlbmdlQmVhcmVyMDE', codeLength: 6 };
    await api.contactResend(body);
    const [, init] = fn.mock.calls[0] as unknown as FetchArgs;
    expect(JSON.parse(String(init.body))).toEqual(body);
    expect(init.headers).not.toHaveProperty('X-Toden-Challenge-Token');
  });

  it('rejects when nothing came back', async () => {
    const api = createVerificationApi(BASE, 'pk_test_x');
    global.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    await expect(api.contactResend({ challengeId: 'c1', clientRequestId: 'req_12345678' })).rejects.toThrow(TypeError);
  });
});
