// The platform's off switch for the camera colour check (2026-12-09).
//
// The colour check refuses a camera feed with no colour before the liveness
// and before a document photo, and it had never run on a real device: a false
// refusal would block honest applicants. Core can switch it off per
// organisation, serving `cameraColourCheck: false` in the workflow config
// (GET /workflows/:id, the /session/start snapshot) and at the top of
// GET /config; while it is on the field is absent. It is the platform's, never
// the integrator's: a prop of that name is ignored and the served value taken.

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

import { readFileSync } from 'fs';
import { join } from 'path';

import { cameraColourCheckOn, servedColourCheck, servedColourCheckOff } from '../lib/camera-colour-switch';
import { mergeWorkflowConfig } from '../config/workflowMerge';
import { mergeServedWorkflow, resolveWorkflow } from '../services/workflowGate';
import { createVerificationStore } from '../store/verificationStore';
import { selfieRetakeAdvice, type SelfieCaptureCheckResult } from '../lib/selfieCaptureCheck';
import type { ResolvedVerificationConfig, VerificationConfig } from '../types/config';
import type { VerificationStore } from '../store/state';

const BASE_URL = 'https://api.example.test';

let users = 0;

/** Props for one mount; each its own user, so the once-per-launch session start is never shared. */
function props(over: Record<string, unknown> = {}): VerificationConfig {
  users += 1;
  return {
    apiKey: 'pk_test_abc',
    workflowId: 'wf_1',
    userId: `colour_user_${users}`,
    metadata: {},
    ...over,
  } as unknown as VerificationConfig;
}

/** Answers each path with its body; anything else with an empty success. */
function serve(bodies: Record<string, unknown>): jest.Mock {
  const fn = jest.fn(async (url: string) => {
    const path = Object.keys(bodies).find((p) => String(url).split('?')[0]!.endsWith(p));
    const payload = path ? bodies[path] : {};
    return {
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => payload,
      text: async () => JSON.stringify(payload),
    };
  });
  (globalThis as { fetch?: unknown }).fetch = fn;
  return fn;
}

const RESOLUTION = (config: Record<string, unknown>) => ({
  workflow: { id: 'wf_1', name: 'Onboarding', version: 3 },
  config: { country: 'NG', ...config },
  environment: 'SANDBOX',
  idTypes: [],
});

const CONFIG_ANSWER = (over: Record<string, unknown> = {}) => ({ environment: 'SANDBOX', idTypes: [], ...over });

const SESSION = (snapshot?: Record<string, unknown>) => ({
  sessionId: 'ses_colour',
  expiresAt: '2026-12-10T00:00:00.000Z',
  resumed: false,
  ...(snapshot ? { configSnapshot: snapshot, workflowVersion: 3 } : {}),
});

/** Lets the session start (a few awaited promises) land. */
async function settle(store: VerificationStore): Promise<void> {
  for (let i = 0; i < 200 && !store.getState().sessionId; i++) await Promise.resolve();
  expect(store.getState().sessionId).toBe('ses_colour');
}

const isOn = (store: VerificationStore) => cameraColourCheckOn(store.getState().serverConfig);

// The store's progress watcher debounces on a timer; fake timers keep it from
// holding jest open after the assertions.
jest.useFakeTimers();

afterEach(() => {
  delete (globalThis as { fetch?: unknown }).fetch;
});

describe('reading the switch', () => {
  it('is on when the field is absent or true, and off only for an explicit false', () => {
    expect(cameraColourCheckOn({})).toBe(true);
    expect(cameraColourCheckOn({ cameraColourCheck: true })).toBe(true);
    expect(cameraColourCheckOn(null)).toBe(true);
    expect(cameraColourCheckOn({ cameraColourCheck: false })).toBe(false);
    expect(servedColourCheckOff(false)).toBe(true);
    for (const v of [undefined, null, true, 'false', 0]) expect(servedColourCheckOff(v)).toBe(false);
  });

  it('is off once any served source says false', () => {
    expect(servedColourCheck(undefined, undefined)).toBeUndefined();
    expect(servedColourCheck(true, undefined)).toBeUndefined();
    expect(servedColourCheck(false, undefined)).toBe(false);
    expect(servedColourCheck(undefined, false)).toBe(false);
    expect(servedColourCheck(true, false)).toBe(false);
  });
});

describe('the integrator cannot set it', () => {
  it('drops a prop of that name from the merged config', () => {
    const merged = mergeWorkflowConfig({ country: 'NG' }, { apiKey: 'k', cameraColourCheck: false });
    expect('cameraColourCheck' in merged).toBe(false);
    const overFlow = mergeWorkflowConfig({ country: 'NG', cameraColourCheck: false }, { apiKey: 'k', cameraColourCheck: true });
    expect('cameraColourCheck' in overFlow).toBe(false);
  });

  it('is not on the public config type', () => {
    const types = readFileSync(join(__dirname, '..', 'types', 'config.ts'), 'utf8');
    expect(types).not.toMatch(/cameraColourCheck/);
  });

  it('takes the served value, not the prop, on a workflow mount', async () => {
    serve({ '/workflows/wf_1': RESOLUTION({}) });
    const on = await resolveWorkflow(props({ cameraColourCheck: false }));
    expect(cameraColourCheckOn(on.serverConfig)).toBe(true);
    expect('cameraColourCheck' in on.config).toBe(false);

    serve({ '/workflows/wf_1': RESOLUTION({ cameraColourCheck: false }) });
    const off = await resolveWorkflow(props({ cameraColourCheck: true }));
    expect(cameraColourCheckOn(off.serverConfig)).toBe(false);
    expect('cameraColourCheck' in off.config).toBe(false);
  });

  it('ignores the prop on a prop-configured mount', async () => {
    serve({ '/session/start': SESSION(), '/config': CONFIG_ANSWER() });
    const p = props({ workflowId: undefined, country: 'NG', cameraColourCheck: false });
    const store = createVerificationStore(p as unknown as ResolvedVerificationConfig);
    await store.getState().loadServerConfig();
    expect(isOn(store)).toBe(true);
  });
});

describe('GET /workflows/:id', () => {
  it.each([
    ['absent', {}, true],
    ['true', { cameraColourCheck: true }, true],
    ['false', { cameraColourCheck: false }, false],
  ])('runs the check when the flow config has it %s: %s', async (_label, flow, on) => {
    serve({ '/workflows/wf_1': RESOLUTION(flow) });
    const result = await resolveWorkflow(props());
    expect(cameraColourCheckOn(result.serverConfig)).toBe(on);
  });
});

describe('GET /config', () => {
  it.each([
    ['absent', {}, true],
    ['true', { cameraColourCheck: true }, true],
    ['false', { cameraColourCheck: false }, false],
  ])('runs the check when /config has it %s', async (_label, over, on) => {
    serve({ '/session/start': SESSION(), '/config': CONFIG_ANSWER(over) });
    const store = createVerificationStore(props({ workflowId: undefined, country: 'NG' }) as unknown as ResolvedVerificationConfig);
    await store.getState().loadServerConfig();
    expect(store.getState().serverConfig.status).toBe('ready');
    expect(isOn(store)).toBe(on);
  });
});

describe('POST /session/start', () => {
  function workflowStore(flow: Record<string, unknown> = {}): VerificationStore {
    const p = props();
    const workflow = { version: 3, props: p, baseUrl: BASE_URL, applicantWorkflow: undefined };
    const serverConfig = { status: 'ready' as const, idTypes: [], fatal: false };
    return createVerificationStore(mergeServedWorkflow(p, { config: { country: 'NG', ...flow } }, BASE_URL), serverConfig, workflow);
  }

  it('switches the check off when the session snapshot says false, even on the version just resolved', async () => {
    serve({ '/session/start': SESSION({ country: 'NG', cameraColourCheck: false }) });
    const store = workflowStore();
    expect(isOn(store)).toBe(true);
    await settle(store);
    expect(isOn(store)).toBe(false);
  });

  it('leaves it on when the snapshot has it absent or true', async () => {
    for (const snapshot of [{ country: 'NG' }, { country: 'NG', cameraColourCheck: true }]) {
      serve({ '/session/start': SESSION(snapshot) });
      const store = workflowStore();
      await settle(store);
      expect(isOn(store)).toBe(true);
    }
  });

  it('keeps it off when /config lands after the session said false', async () => {
    serve({ '/session/start': SESSION({ country: 'NG', cameraColourCheck: false }), '/config': CONFIG_ANSWER() });
    const store = createVerificationStore(props({ country: 'NG' }) as unknown as ResolvedVerificationConfig);
    await settle(store);
    expect(isOn(store)).toBe(false);
    await store.getState().loadServerConfig();
    expect(isOn(store)).toBe(false);
  });
});

describe('the selfie capture check', () => {
  const noColour = { face: true, usable: false, problem: 'dark', reason: 'no_colour', colour: false } as SelfieCaptureCheckResult;

  it('asks for a retake on no_colour while the check is on', () => {
    expect(selfieRetakeAdvice(noColour, 0)?.problem).toBe('no_colour');
    expect(selfieRetakeAdvice(noColour, 0, true)?.problem).toBe('no_colour');
  });

  it('asks nothing for no_colour while the platform has the check off', () => {
    expect(selfieRetakeAdvice(noColour, 0, false)).toBeNull();
  });

  it('still asks for the other problems while it is off', () => {
    const blurry = { face: true, usable: false, problem: 'blurry', reason: 'blurry' } as SelfieCaptureCheckResult;
    expect(selfieRetakeAdvice(blurry, 0, false)?.problem).toBe('blurry');
  });
});

// The hooks draw with the camera, which this test does not load: where each
// one reads the switch is pinned from the source, as cameraColour.test.ts does.
describe('every consumer stands down when the switch is off', () => {
  const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

  it('the document camera reads no frame colour, holds nothing and says nothing', () => {
    const auto = read('capture/useAutoCapture.ts');
    // The worklet: no reading at all.
    expect(auto).toMatch(/const colour = colourCheck \? readFrameColour\(frame\) : null;/);
    // No verdict, so no journey event and no notice.
    expect(auto).toMatch(/const colour = o\.colourCheck \? colourWatch\.offer\(/);
    expect(auto.indexOf("recordJourneyEvent('camera_no_colour')")).toBeGreaterThan(auto.indexOf('o.colourCheck ? colourWatch.offer('));
    // Neither route held: auto-capture and the manual shutter share colourHolds.
    expect(auto).toMatch(/optsRef\.current\.colourCheck && colourHoldsStart\(colourWatch\.state\)/);
    expect(auto).not.toMatch(/shutterBlocked: \(\) => corners\.isBlocked\(\) \|\| colourHoldsStart/);
    expect(auto).toMatch(/noColour: colourCheck && noColour,/);
    expect(auto).toMatch(/if \(cameraActive && colourCheck\) return;/);
  });

  it('the viewfinder passes the served switch', () => {
    const finder = read('components/CameraViewfinder.tsx');
    expect(finder).toMatch(/const colourCheck = useFlowState\(\(s\) => cameraColourCheckOn\(s\.serverConfig\)\);/);
    expect(finder).toMatch(/cameraActive: active && ready,\s*colourCheck,/);
  });

  it('the liveness reads no face colour, feeds no verdict and lets go of a hold', () => {
    const step = read('screens/LivenessStep.tsx');
    expect(step).toMatch(/const colourCheck = useFlowState\(\(s\) => cameraColourCheckOn\(s\.serverConfig\)\);/);
    expect(step).toMatch(/const colour = colourCheckRef\.current\s*\? colourWatchRef\.current\.offer\(\(\) => readColourOfRgb\(data\.faceRgb\)/);
    expect(step).toMatch(/livenessRef\.current\.setCameraColour\(INITIAL_COLOUR_STATE\)/);
    // setCameraColour is the only way the machine holds or says anything about colour.
    const hook = read('liveness/useLiveness.ts');
    expect(hook.match(/colourHoldRef\.current = /g)).toHaveLength(1);
  });

  it('the selfie check is told the switch in both places', () => {
    expect(read('screens/LivenessStep.tsx')).toMatch(/checkRetakes,\s*colourCheck,\s*\)/);
    expect(read('screens/liveness/useSelfieUpload.ts')).toMatch(/checkRetakes, colourCheck\)/);
  });
});
