// A resumed session runs the workflow version it was pinned to. Core judges
// the submission by that version, so a session pinned at v56 (with a bank
// account step) and resumed after v61 (without one) was walked past the step
// it would be refused for: 422 bank_account_required (2026-12-02).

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
  () => ({
    getItemAsync: jest.fn(async () => null),
    setItemAsync: jest.fn(async () => undefined),
    deleteItemAsync: jest.fn(async () => undefined),
  }),
  { virtual: true },
);

import { createVerificationStore } from '../store/verificationStore';
import { buildStepOrder } from '../config/stepOrder';
import { stepOrderOptions } from '../store/derive';
import { pinnedWorkflowConfig } from '../services/pinnedWorkflow';
import { mergeServedWorkflow, type MountedWorkflow } from '../services/workflowGate';
import type { SessionStartResponse } from '../services/api-types';
import type { VerificationConfig } from '../types/config';
import type { VerificationStore } from '../store/state';

const BASE_URL = 'https://api.example.test';
const RESOLVED_VERSION = 61;
// v61, as GET /workflows/:id serves it now: no bank account step.
const CURRENT = { country: 'NG', enableLiveness: false };
// v56, as the session was pinned: a bank account step.
const PINNED = { country: 'NG', enableLiveness: false, bankAccount: { enabled: true, countries: ['NG'] } };

let users = 0;

/** Props for one mount; each its own user, so the once-per-launch start is never shared between tests. */
function props(): VerificationConfig {
  users += 1;
  return { apiKey: 'pk_test_abc', workflowId: 'wf_1', userId: `user_${users}`, metadata: {} } as VerificationConfig;
}

function mounted(p: VerificationConfig, applicantWorkflow: MountedWorkflow['applicantWorkflow'] = undefined): MountedWorkflow {
  return { version: RESOLVED_VERSION, props: p, baseUrl: BASE_URL, applicantWorkflow };
}

function startResponse(over: Partial<SessionStartResponse> = {}): SessionStartResponse {
  return {
    sessionId: 'ses_1',
    expiresAt: '2026-12-03T00:00:00.000Z',
    resumed: true,
    configSnapshot: PINNED,
    workflowVersion: 56,
    ...over,
  };
}

/** Answers /session/start with `body`; everything else with an empty success. */
function serveSessionStart(body: SessionStartResponse): void {
  (globalThis as { fetch?: unknown }).fetch = jest.fn(async (url: string) => {
    const payload = String(url).endsWith('/session/start') ? body : {};
    return {
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => payload,
      text: async () => JSON.stringify(payload),
    };
  });
}

/** A workflow mount at v61 whose session start answers `body`, settled. */
async function mountAndStart(body: SessionStartResponse): Promise<VerificationStore> {
  serveSessionStart(body);
  const p = props();
  const workflow = mounted(p);
  const store = createVerificationStore(mergeServedWorkflow(p, { config: CURRENT }, BASE_URL), undefined, workflow);
  for (let i = 0; i < 200 && !store.getState().sessionId; i++) await Promise.resolve();
  expect(store.getState().sessionId).toBe('ses_1');
  return store;
}

const stepOrder = (store: VerificationStore) => buildStepOrder(stepOrderOptions(store.getState()));

// The store's progress watcher debounces on a timer; fake timers keep it from
// holding jest open after the assertions.
jest.useFakeTimers();

afterEach(() => {
  delete (globalThis as { fetch?: unknown }).fetch;
});

describe('a session resumed on another workflow version', () => {
  it('runs the pinned version: the bank account step comes back', async () => {
    const store = await mountAndStart(
      startResponse({
        progress: {
          step: 'bank-account',
          data: { selectedCountry: 'NG', selectedIdType: 'nin', idNumber: '12345678901' },
        },
      }),
    );
    const s = store.getState();
    expect(s.config.bankAccount).toEqual({ enabled: true, countries: ['NG'] });
    expect(stepOrder(store)).toContain('bank-account');
    // The props survive the re-merge, and the progress restored onto the pinned flow.
    expect(s.config.apiKey).toBe('pk_test_abc');
    expect(s.config.workflowId).toBe('wf_1');
    expect(s.currentStep).toBe('bank-account');
    expect(s.idNumber).toBe('12345678901');
    expect(s.sessionId).toBe('ses_1');
  });

  it("opens on the pinned version's opening step when nothing was saved to restore", async () => {
    const store = await mountAndStart(startResponse({ configSnapshot: { ...PINNED, consentStep: false } }));
    expect(store.getState().config.consentStep).toBe(false);
    expect(store.getState().currentStep).not.toBe('consent');
    expect(store.getState().currentStep).toBe(stepOrder(store)[0]);
  });

  it('keeps the server config the mount resolved', async () => {
    serveSessionStart(startResponse());
    const p = props();
    const serverConfig = {
      status: 'ready' as const,
      idTypes: [],
      branding: { companyName: 'Acme' },
      fatal: false,
    };
    const store = createVerificationStore(
      mergeServedWorkflow(p, { config: CURRENT }, BASE_URL),
      serverConfig as never,
      mounted(p),
    );
    for (let i = 0; i < 200 && !store.getState().sessionId; i++) await Promise.resolve();
    expect(store.getState().config.bankAccount).toBeDefined();
    expect(store.getState().serverConfig).toBe(serverConfig);
  });
});

describe('a session that keeps the resolved flow', () => {
  it.each([
    ['a fresh session', { resumed: false }],
    ['a resumed session on the same version', { workflowVersion: RESOLVED_VERSION }],
    ['a resumed session with no recorded version', { workflowVersion: null }],
    ['a resumed session from a server without the snapshot', { configSnapshot: undefined }],
  ])('%s', async (_name, over) => {
    const store = await mountAndStart(startResponse(over as Partial<SessionStartResponse>));
    expect(store.getState().config.bankAccount).toBeUndefined();
    expect(stepOrder(store)).not.toContain('bank-account');
  });

  it('a mount with no resolved workflow', async () => {
    serveSessionStart(startResponse());
    const p = props();
    const store = createVerificationStore(mergeServedWorkflow(p, { config: CURRENT }, BASE_URL));
    for (let i = 0; i < 200 && !store.getState().sessionId; i++) await Promise.resolve();
    expect(store.getState().sessionId).toBe('ses_1');
    expect(store.getState().config.bankAccount).toBeUndefined();
  });
});

describe('pinnedWorkflowConfig', () => {
  const applicant = (id: string) => ({ id, name: id, version: 1, config: { livenessMode: 'passive' } });

  it('uses the session applicant workflow when Core names one, null included', () => {
    const p = props();
    const withApplicant = pinnedWorkflowConfig(mounted(p, applicant('aw_current')), startResponse({ applicantWorkflow: applicant('aw_pinned') }));
    expect(withApplicant?.applicantWorkflowId).toBe('aw_pinned');
    const withNone = pinnedWorkflowConfig(mounted(p, applicant('aw_current')), startResponse({ applicantWorkflow: null }));
    expect(withNone?.applicantWorkflowId).toBeUndefined();
  });

  it("keeps the mount's applicant workflow when the response leaves the key out", () => {
    const config = pinnedWorkflowConfig(mounted(props(), applicant('aw_current')), startResponse());
    expect(config?.applicantWorkflowId).toBe('aw_current');
  });

  it('drops keys the resolved version set and the pinned one did not', () => {
    const p = props();
    const current = mergeServedWorkflow(p, { config: { ...CURRENT, questionnaire: { enabled: true } } }, BASE_URL);
    expect(current.questionnaire).toBeDefined();
    const pinned = pinnedWorkflowConfig(mounted(p), startResponse());
    expect(pinned?.questionnaire).toBeUndefined();
  });
});
