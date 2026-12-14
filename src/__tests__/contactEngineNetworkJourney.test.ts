import { createVerificationApi } from '../services/api';

// ─── A contact request that got no answer, on the journey (4.5.0) ────────────
//
// 4.5.0's api.ts records `network_error` for a request that never got an
// answer. Every send now goes through `contactSendTimed`, so it must record
// what `contactSend` records, or a flag-off send would lose the event. The
// person's resend records too; the background status poll does not.

const mockEvents: string[] = [];
jest.mock('../lib/step-log', () => ({
  ...(jest.requireActual('../lib/step-log') as object),
  recordJourneyEvent: (code: string, detail?: string) => mockEvents.push(`${code}:${detail}`),
}));

const BASE = 'https://kyc.example';
const sendBody = { channel: 'phone' as const, destination: '+2348012345678', codeLength: 6, via: 'sms' as const };

beforeEach(() => {
  mockEvents.length = 0;
  global.fetch = jest.fn(async () => {
    throw new TypeError('Network request failed');
  }) as unknown as typeof fetch;
});

describe('a contact request with no answer', () => {
  it('records the same event on contactSendTimed as on contactSend', async () => {
    const api = createVerificationApi(BASE, 'pk_test_x');
    await expect(api.contactSend(sendBody)).rejects.toThrow('Network request failed');
    const legacy = [...mockEvents];
    mockEvents.length = 0;
    await expect(api.contactSendTimed(sendBody)).rejects.toThrow('Network request failed');
    expect(legacy).toEqual(['network_error:other']);
    expect(mockEvents).toEqual(legacy);
  });

  it('records the resend, not the status poll', async () => {
    const api = createVerificationApi(BASE, 'pk_test_x');
    await expect(api.contactResend({ challengeId: 'c1', clientRequestId: 'req_12345678' })).rejects.toThrow();
    expect(mockEvents).toEqual(['network_error:other']);
    await expect(api.contactChallengeStatus('c1')).rejects.toThrow();
    expect(mockEvents).toEqual(['network_error:other']);
  });

  it('records nothing for an HTTP refusal', async () => {
    global.fetch = jest.fn(async () => new Response(JSON.stringify({ error: 'invalid_destination' }), { status: 400 })) as unknown as typeof fetch;
    const api = createVerificationApi(BASE, 'pk_test_x');
    await expect(api.contactSendTimed(sendBody)).rejects.toThrow();
    expect(mockEvents).toEqual([]);
  });
});
