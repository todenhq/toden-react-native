// KYB without a workflow (Core a10ee0c57): the session must be started as a
// business one, or the server files it as a person's and refuses the business
// submission (422 workflow_subject_mismatch). An individual mount's request
// stays exactly as it was.

jest.mock('../presence/fs', () => ({ readJsonFile: () => ({}), writeJsonFile: () => undefined }));
jest.mock('../services/fingerprint-sources', () => ({
  ...jest.requireActual('../services/fingerprint-sources'),
  persistentDeviceId: async () => 'dev_ref_1',
}));
jest.mock('../services/deviceMetadata', () => ({
  ...jest.requireActual('../services/deviceMetadata'),
  collectDeviceMetadata: () => ({ platform: 'ios' }),
}));
jest.mock(
  'expo-secure-store',
  () => {
    const items: Record<string, string> = {};
    return {
      __items: items,
      getItemAsync: jest.fn(async (key: string) => items[key] ?? null),
      setItemAsync: jest.fn(async (key: string, value: string) => {
        items[key] = value;
      }),
      deleteItemAsync: jest.fn(async (key: string) => {
        delete items[key];
      }),
    };
  },
  { virtual: true },
);

import { businessSessionConfig } from '../config/business';
import { remountAttemptSession } from '../store/session';
import '../presence/secure-token';

// Core's own fixture (verification-switches.integration.test.ts).
const business = { country: 'NG', products: ['business'] };

async function startBody(config: Record<string, unknown>) {
  const startSession = jest.fn(async (_body: Record<string, unknown>) => ({ sessionId: "ses_1" }));
  const state = { config: { apiKey: 'pk_test_abc', ...config }, api: { startSession }, setSessionId: jest.fn() };
  const store = { getState: () => state } as unknown as Parameters<typeof remountAttemptSession>[0];
  await remountAttemptSession(store);
  return startSession.mock.calls[0]![0];
}

describe('starting a session for KYB without a workflow', () => {
  it('names the business subject and its registry config', async () => {
    const body = await startBody({ subjectType: 'business', business });
    expect(body['config']).toEqual({ subjectType: 'business', business });
  });

  it('sends no config for an individual mount', async () => {
    const body = await startBody({ country: 'NG' });
    expect(body).not.toHaveProperty('config');
    expect(Object.keys(body).sort()).toEqual(['device', 'deviceRef', 'externalUserId']);
  });

  it('sends no config for a workflow mount, business or not', async () => {
    const body = await startBody({ workflowId: 'wf_1', subjectType: 'business', business });
    expect(body).not.toHaveProperty('config');
    expect(body['workflowId']).toBe('wf_1');
  });
});

describe('businessSessionConfig', () => {
  it('needs both halves, as the business flow does', () => {
    expect(businessSessionConfig({ subjectType: 'business' })).toBeUndefined();
    expect(businessSessionConfig({ business })).toBeUndefined();
  });

  it('leaves a scoped business flow alone', () => {
    expect(businessSessionConfig({ subjectType: 'business', business, scope: 'address' })).toBeUndefined();
  });
});
