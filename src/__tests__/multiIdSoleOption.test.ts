// A later multi-ID check with one possible ID (2026-12-02, BVN second).
import { createVerificationStore } from '../store/verificationStore';
import { backSkipsSoleOptionPicker } from '../store/multi-id-back';
import type { IdType, ResolvedVerificationConfig } from '../types/config';
import type { ServerConfigState } from '../store/serverConfig';

jest.useFakeTimers();
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

jest.mock('../services/api', () => {
  const actual = jest.requireActual('../services/api');
  return { ...actual, createVerificationApi: () => ({}) };
});

const FEATURES = { documentVerification: true, livenessCheck: false, govDbCheck: true };
const READY = {
  status: 'ready',
  idTypes: ['bvn', 'nin-slip', 'pvc'].map((idType) => ({ country: 'NG', idType, features: FEATURES })),
  fatal: false,
} as unknown as ServerConfigState;

// Its picker is skipped (IdTypeStep picks the ID), so Back from its screen
// steps into the check before it, as the web SDK's backFromCheckAction does,
// instead of onto a picker with a list of one.

const config = (secondSlot: string[]) =>
  ({
    apiKey: 'pk_test_x',
    country: 'NG',
    consentStep: false,
    enableSelfie: false,
    multiId: { count: 2, minPassed: 2 },
    countries: [{ country: 'NG', multiIdSlots: [{ idTypes: ['pvc'] }, { idTypes: secondSlot }] }],
    metadata: {},
  }) as unknown as ResolvedVerificationConfig;

/** The first check (a PVC photo) committed, then the second picked as the picker does. */
function onSecondCheck(secondSlot: string[], picked: string) {
  const store = createVerificationStore(config(secondSlot), READY);
  store.setState({ selectedIdType: 'pvc' as IdType, currentStep: 'document-capture', mediaIds: { documentFront: 'med_pvc' } });
  store.getState().keepDocumentPreview({ idType: 'pvc' as IdType, front: 'file:///pvc.jpg' });
  store.getState().nextStep();
  expect(store.getState().multiIdSlots.map((s) => s.idType)).toEqual(['pvc']);
  store.getState().setIdType(picked as IdType);
  store.getState().nextStep();
  return store;
}

describe('Back from the second check when it has one possible ID', () => {
  it("steps into the first check, its photo restored, past the empty picker", () => {
    const store = onSecondCheck(['bvn'], 'bvn');
    expect(store.getState().currentStep).toBe('id-input');
    expect(backSkipsSoleOptionPicker(store.getState())).toBe(true);
    store.getState().previousStep();
    const s = store.getState();
    expect(s.currentStep).toBe('document-capture');
    expect(s.selectedIdType).toBe('pvc');
    expect(s.multiIdSlots).toEqual([]);
  });

  it('still goes back to the picker when the check offers a choice', () => {
    const store = onSecondCheck(['bvn', 'nin-slip'], 'bvn');
    expect(backSkipsSoleOptionPicker(store.getState())).toBe(false);
    store.getState().previousStep();
    expect(store.getState().currentStep).toBe('id-type');
  });
});

// ONE ID to offer on ANY flow is no choice: the list is never shown (user,
// 2026-12-02). Arrived at by Back, it steps on back past itself.
describe('an ID list of one', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { readFileSync } = require('node:fs') as typeof import('node:fs');
  const step = readFileSync(require.resolve('../screens/IdTypeStep.tsx'), 'utf8');

  it('is skipped on any flow, single-ID or multi-ID, unless the country is picked on it', () => {
    expect(step).toMatch(/visible\.length === 1 && !countryHere/);
  });

  it('steps on back past itself when arrived at by Back', () => {
    expect(step).toMatch(/if \(navDirection === 'back'\) \{\s*store\.getState\(\)\.previousStep\(\);/);
  });

  it('is arrived at as Back from an ID screen on a single-ID flow', () => {
    const store = createVerificationStore(
      { apiKey: 'pk_test_x', country: 'NG', consentStep: false, enableSelfie: false, metadata: {} } as unknown as ResolvedVerificationConfig,
      READY,
    );
    store.setState({ selectedIdType: 'bvn' as IdType, currentStep: 'id-input' });
    store.getState().previousStep();
    expect(store.getState().currentStep).toBe('id-type');
    expect(store.getState().navDirection).toBe('back');
  });
});

// A later check keeps what it held when the applicant steps back out of it
// (2026-12-02: the BVN was empty again after Back to consent and forward).
describe('a later check walked again', () => {
  const twoNumbers = () => {
    const store = createVerificationStore(
      {
        apiKey: 'pk_test_x',
        country: 'NG',
        consentStep: false,
        enableSelfie: false,
        multiId: { count: 2, minPassed: 2 },
        countries: [{ country: 'NG', multiIdSlots: [{ idTypes: ['nin-slip', 'pvc'] }, { idTypes: ['bvn'] }] }],
        metadata: {},
      } as unknown as ResolvedVerificationConfig,
      READY,
    );
    store.setState({ selectedIdType: 'pvc' as IdType, currentStep: 'document-capture', mediaIds: { documentFront: 'med_pvc' } });
    store.getState().nextStep();
    store.getState().setIdType('bvn' as IdType);
    store.getState().setIdNumber('22222222222');
    return store;
  };

  it('puts the BVN back when the second check picks it again', () => {
    const store = twoNumbers();
    store.getState().uncommitMultiIdSlot('document-capture');
    expect(store.getState().selectedIdType).toBe('pvc');
    store.getState().commitMultiIdSlot('id-type');
    store.getState().setIdType('bvn' as IdType);
    expect(store.getState().idNumber).toBe('22222222222');
  });

  it('is dropped by a change of country', () => {
    const store = twoNumbers();
    store.getState().uncommitMultiIdSlot('document-capture');
    store.getState().setCountry('GH');
    expect(store.getState().multiIdDrafts).toEqual({});
  });
});

// The multi-ID strip showed over a full-screen camera, under the status bar
// (2026-12-02). It hides there, without changing the tree, so the camera
// screen is not remounted when it goes full screen.
describe('the multi-ID strip over a full-screen camera', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { readFileSync } = require('node:fs') as typeof import('node:fs');
  const view = readFileSync(require.resolve('../components/StepView.tsx'), 'utf8');

  it('is not drawn while the camera has the whole screen', () => {
    expect(view).toContain('{immersive ? null : <MultiIdProgress plan={plan} />}');
  });
});

// A chosen ID card's tint is see-through on a branded dark theme, and Android
// drew its elevation shadow through it as a dark block (2026-12-02).
describe('the chosen ID card on Android', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { readFileSync } = require('node:fs') as typeof import('node:fs');
  const step = (): string => readFileSync(require.resolve('../screens/IdTypeStep.tsx'), 'utf8');

  it('has no elevation shadow', () => {
    expect(step()).not.toMatch(/elevation|shadowOpacity/);
  });

  // Separate cards, big glyphs, no chevron, and a haptic on the tap (user,
  // 2026-12-02).
  it('is felt when tapped, and keeps its cards and glyphs', () => {
    expect(step()).toMatch(/const pick = \(key: IdType\): void => \{[\s\S]*?tapHaptic\(\);/);
    expect(step()).toContain('size={40}');
    expect(step()).toContain('marginBottom: 12');
    expect(step()).not.toContain('chevron-right');
    // On the chip intro's soft surface.
    expect(step()).toContain('colors.surfaceSoft');
  });
});
