// The tester's "Test result" pick (2026-12-11; a sheet on the opening
// screen's Continue since 2026-12-12): offered only when Core serves
// `testResultPicker: true` in Sandbox or Development, sent as `testOutcome` on
// the submission only for a pick, and kept across a resume.
import { readFileSync } from 'fs';
import { join } from 'path';

import { createVerificationStore } from '../store/verificationStore';
import { buildVerifyRequest } from '../store/submit';
import { buildApplicantVerifyRequest } from '../store/submitApplicant';
import { adoptServedTestResultPicker, progressFromState, restoreAttemptProgress } from '../store/session';
import {
  TEST_RESULT_OPTIONS,
  isTestOutcome,
  restoredTestOutcome,
  testOutcomeField,
  testOutcomeLabelKey,
  testResultAskDue,
  testResultChoices,
  testResultControlShown,
  testResultPickMade,
  testResultTone,
  testResultPickerOffered,
} from '../lib/testResult';
import { TEST_RESULT_FIXED_TEXTS } from '../i18n/fixed/testResult';
import { defaultText } from '../i18n/translate';
import type { ResolvedVerificationConfig } from '../types/config';
import type { ServerConfigState } from '../store/serverConfig';
import type { SessionStartResponse } from '../services/api-types';

jest.useFakeTimers();
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

jest.mock('../services/api', () => {
  const actual = jest.requireActual('../services/api');
  return { ...actual, createVerificationApi: () => ({}) };
});

const FEATURES = { documentVerification: true, livenessCheck: false, govDbCheck: true };

function serverConfig(over: Partial<ServerConfigState>): ServerConfigState {
  return {
    status: 'ready',
    idTypes: [{ country: 'NG', idType: 'bvn', features: FEATURES }],
    fatal: false,
    ...over,
  } as unknown as ServerConfigState;
}

const config = () =>
  ({ apiKey: 'pk_test_x', country: 'NG', enableSelfie: false, metadata: {} }) as unknown as ResolvedVerificationConfig;

const OFFERED = serverConfig({ environment: 'SANDBOX', testResultPicker: true });

describe('whether the picker is offered', () => {
  it('shows in Sandbox and Development when Core offers it', () => {
    expect(testResultPickerOffered({ environment: 'SANDBOX', testResultPicker: true })).toBe(true);
    expect(testResultPickerOffered({ environment: 'DEVELOPMENT', testResultPicker: true })).toBe(true);
  });

  it('stays hidden while Core does not offer it', () => {
    expect(testResultPickerOffered({ environment: 'SANDBOX' })).toBe(false);
    expect(testResultPickerOffered({ environment: 'SANDBOX', testResultPicker: false })).toBe(false);
    expect(testResultPickerOffered(null)).toBe(false);
  });

  it('never shows in Production, or before Core said the environment', () => {
    expect(testResultPickerOffered({ environment: 'PRODUCTION', testResultPicker: true })).toBe(false);
    expect(testResultPickerOffered({ testResultPicker: true })).toBe(false);
  });

  it('is offered by the session snapshot too, and stays offered', () => {
    const store = createVerificationStore(config(), serverConfig({ environment: 'DEVELOPMENT' }));
    expect(testResultPickerOffered(store.getState().serverConfig)).toBe(false);
    adoptServedTestResultPicker(store, { sessionId: 's', configSnapshot: { testResultPicker: true } } as unknown as SessionStartResponse);
    expect(testResultPickerOffered(store.getState().serverConfig)).toBe(true);
    adoptServedTestResultPicker(store, { sessionId: 's', configSnapshot: {} } as unknown as SessionStartResponse);
    expect(store.getState().serverConfig.testResultPicker).toBe(true);
  });
});

describe('the submission', () => {
  it('carries the pick as testOutcome', () => {
    const store = createVerificationStore(config(), OFFERED);
    store.getState().setTestOutcome('declined');
    const request = buildVerifyRequest(store.getState(), undefined);
    expect(request.testOutcome).toBe('declined');
  });

  it('leaves the key out for the real result', () => {
    const store = createVerificationStore(config(), OFFERED);
    store.getState().setTestOutcome('approved');
    store.getState().setTestOutcome(null);
    expect('testOutcome' in buildVerifyRequest(store.getState(), undefined)).toBe(false);
  });

  it('never sends a pick in Production or when Core stopped offering the card', () => {
    const live = createVerificationStore(config(), serverConfig({ environment: 'PRODUCTION', testResultPicker: true }));
    live.getState().setTestOutcome('approved');
    expect('testOutcome' in buildVerifyRequest(live.getState(), undefined)).toBe(false);
    const off = createVerificationStore(config(), serverConfig({ environment: 'SANDBOX' }));
    off.getState().setTestOutcome('review');
    expect('testOutcome' in buildVerifyRequest(off.getState(), undefined)).toBe(false);
  });

  it("reaches a business application's applicant verification too", () => {
    const store = createVerificationStore(config(), OFFERED);
    store.getState().setTestOutcome('review');
    expect(buildApplicantVerifyRequest(store.getState(), 'kp_1', undefined).testOutcome).toBe('review');
  });

  it('is shaped by one pure rule', () => {
    expect(testOutcomeField(OFFERED, 'approved')).toEqual({ testOutcome: 'approved' });
    expect(testOutcomeField(OFFERED, null)).toEqual({});
  });
});

describe('a resumed session', () => {
  it('keeps the pick', () => {
    const first = createVerificationStore(config(), OFFERED);
    first.getState().setTestOutcome('review');
    const saved = JSON.parse(JSON.stringify(progressFromState(first.getState())));
    expect(saved.data.testOutcome).toBe('review');

    const resumed = createVerificationStore(config(), OFFERED);
    restoreAttemptProgress(resumed, { ...saved, step: 'id-input' });
    expect(resumed.getState().testOutcome).toBe('review');
    expect(buildVerifyRequest(resumed.getState(), undefined).testOutcome).toBe('review');
  });

  it('restores nothing from a value Core does not accept', () => {
    expect(restoredTestOutcome('rejected')).toBeNull();
    expect(restoredTestOutcome(undefined)).toBeNull();
    const resumed = createVerificationStore(config(), OFFERED);
    restoreAttemptProgress(resumed, { step: 'id-input', data: { testOutcome: 'maybe' } } as never);
    expect(resumed.getState().testOutcome).toBeNull();
  });
});

describe('the sheet', () => {
  it('offers the real result first, then the three outcomes Core accepts', () => {
    expect(TEST_RESULT_OPTIONS.map((o) => o.outcome)).toEqual([null, 'approved', 'review', 'declined']);
    expect(TEST_RESULT_OPTIONS.slice(1).every((o) => isTestOutcome(o.outcome))).toBe(true);
  });

  it('reads the shared English wording', () => {
    expect(defaultText('testResult.title')).toBe('Test result');
    expect(defaultText(testOutcomeLabelKey('review'))).toBe('In review');
    expect(defaultText('testResult.indicator', { result: 'Declined' })).toBe('Test result: Declined');
    expect(Object.values(TEST_RESULT_FIXED_TEXTS).some((text) => text.includes('—'))).toBe(false);
  });

  it('is no longer drawn on the opening screen; the sheet is, as a radio group', () => {
    const stepView = readFileSync(join(__dirname, '../components/StepView.tsx'), 'utf8');
    expect(stepView).not.toContain('TestResultCard');
    expect(stepView).toContain('<TestResultSheet />');
    const sheet = readFileSync(join(__dirname, '../components/TestResultSheet.tsx'), 'utf8');
    expect(sheet).toContain('<FloatingSheet visible={open}');
    expect(sheet).toContain('<SheetBody>');
    expect(sheet).toContain('accessibilityRole="radiogroup"');
    expect(sheet).toContain('accessibilityRole="radio"');
    expect(sheet).toContain("t('testResult.tag')");
    expect(sheet).toContain("t('common.continue')");
    expect(sheet).toContain('testResultChoices(environment)');
  });
});

const DEVELOPMENT = serverConfig({ environment: 'DEVELOPMENT', testResultPicker: true });

describe('the choices', () => {
  it('in Sandbox: the three results, Approved first and selected', () => {
    expect(testResultChoices('SANDBOX')).toEqual(['approved', 'review', 'declined']);
  });

  it('in Development: all four, Real result first and selected', () => {
    expect(testResultChoices('DEVELOPMENT')).toEqual([null, 'approved', 'review', 'declined']);
  });
});

describe('Continue on the opening screen', () => {
  it('opens the sheet when the picker is offered and nothing was picked', () => {
    const store = createVerificationStore(config(), OFFERED);
    store.getState().nextStep();
    expect(store.getState().currentStep).toBe('consent');
    expect(store.getState().testResultAsking).toBe(true);
  });

  it('moves on directly once a pick exists', () => {
    const store = createVerificationStore(config(), DEVELOPMENT);
    store.getState().setTestOutcome(null);
    store.getState().nextStep();
    expect(store.getState().testResultAsking).toBe(false);
    expect(store.getState().currentStep).not.toBe('consent');
  });

  it('moves on directly when the picker is not offered', () => {
    for (const served of [serverConfig({ environment: 'SANDBOX' }), serverConfig({ environment: 'PRODUCTION', testResultPicker: true })]) {
      const store = createVerificationStore(config(), served);
      store.getState().nextStep();
      expect(store.getState().testResultAsking).toBe(false);
      expect(store.getState().currentStep).not.toBe('consent');
    }
  });

  it('stays on the screen, with no pick, when the sheet is closed; Continue asks again', () => {
    const store = createVerificationStore(config(), OFFERED);
    store.getState().nextStep();
    store.getState().dismissTestResult();
    expect(store.getState().testResultAsking).toBe(false);
    expect(store.getState().currentStep).toBe('consent');
    expect(store.getState().testOutcomeChosen).toBe(false);
    store.getState().nextStep();
    expect(store.getState().testResultAsking).toBe(true);
    expect(store.getState().currentStep).toBe('consent');
  });

  it("saves the pick and moves on with the sheet's Continue", () => {
    const store = createVerificationStore(config(), OFFERED);
    store.getState().nextStep();
    store.getState().confirmTestResult('declined');
    expect(store.getState().testOutcome).toBe('declined');
    expect(store.getState().testOutcomeChosen).toBe(true);
    expect(store.getState().testResultAsking).toBe(false);
    expect(store.getState().currentStep).not.toBe('consent');
  });
});

describe('a resumed session and the sheet', () => {
  it('with a saved pick is not asked again, Real result included in Development', () => {
    const first = createVerificationStore(config(), DEVELOPMENT);
    first.getState().setTestOutcome(null);
    const saved = JSON.parse(JSON.stringify(progressFromState(first.getState())));
    expect(saved.data.testOutcomeChosen).toBe(true);
    const resumed = createVerificationStore(config(), DEVELOPMENT);
    restoreAttemptProgress(resumed, { ...saved, step: 'consent' });
    expect(testResultAskDue(resumed.getState())).toBe(false);
  });

  it('with a saved Real result in Sandbox counts as no pick', () => {
    expect(testResultPickMade('SANDBOX', true, null)).toBe(false);
    expect(testResultPickMade('SANDBOX', true, 'approved')).toBe(true);
    expect(testResultPickMade('DEVELOPMENT', true, null)).toBe(true);
    const resumed = createVerificationStore(config(), OFFERED);
    restoreAttemptProgress(resumed, { step: 'consent', data: { testOutcomeChosen: true } } as never);
    expect(resumed.getState().testOutcomeChosen).toBe(true);
    expect(testResultAskDue(resumed.getState())).toBe(true);
  });
});

describe("the header's tester control", () => {
  const facts = (over: Partial<Parameters<typeof testResultControlShown>[0]>) =>
    testResultControlShown({ serverConfig: OFFERED, testOutcomeChosen: true, testOutcome: 'review', submitted: false, ...over });

  it('shows only when offered, picked and not submitted', () => {
    expect(facts({})).toBe(true);
    expect(facts({ serverConfig: serverConfig({ environment: 'SANDBOX' }) })).toBe(false);
    expect(facts({ serverConfig: serverConfig({ environment: 'PRODUCTION', testResultPicker: true }) })).toBe(false);
    expect(facts({ testOutcomeChosen: false, testOutcome: null })).toBe(false);
    expect(facts({ testOutcome: null })).toBe(false); // Real result is no pick in Sandbox
    expect(facts({ serverConfig: DEVELOPMENT, testOutcome: null })).toBe(true);
    expect(facts({ submitted: true })).toBe(false);
  });

  it('tints its dot by the pick', () => {
    expect(testResultTone('approved')).toBe('success');
    expect(testResultTone('review')).toBe('warning');
    expect(testResultTone('declined')).toBe('error');
    expect(testResultTone(null)).toBe('neutral');
  });

  it('sits in the header capsule, named for the change and the result, with the dot', () => {
    const header = readFileSync(join(__dirname, '../components/VerificationSheet.tsx'), 'utf8');
    expect(header).toContain('<TestResultControl plain={grouped} />');
    const control = readFileSync(join(__dirname, '../components/TestResultControl.tsx'), 'utf8');
    expect(control).toContain("t('testResult.change', { result: t(option.labelKey) })");
    expect(control).toContain('dot={tint}');
    expect(defaultText('testResult.change', { result: 'In review' })).toBe('Change test result, now In review');
  });

  it('opens the sheet in change mode, saves the new pick and leaves the step', () => {
    const store = createVerificationStore(config(), OFFERED);
    store.getState().nextStep();
    store.getState().confirmTestResult('review');
    const step = store.getState().currentStep;
    store.getState().changeTestResult();
    expect(store.getState().testResultChanging).toBe(true);
    store.getState().confirmTestResult('approved');
    expect(store.getState().testOutcome).toBe('approved');
    expect(store.getState().testOutcomeChosen).toBe(true);
    expect(store.getState().testResultChanging).toBe(false);
    expect(store.getState().currentStep).toBe(step);
    expect((progressFromState(store.getState()).data as Record<string, unknown>)['testOutcome']).toBe('approved');
  });

  it('changes nothing when the sheet is closed', () => {
    const store = createVerificationStore(config(), OFFERED);
    store.getState().nextStep();
    store.getState().confirmTestResult('declined');
    const step = store.getState().currentStep;
    store.getState().changeTestResult();
    store.getState().dismissTestResult();
    expect(store.getState().testResultChanging).toBe(false);
    expect(store.getState().testOutcome).toBe('declined');
    expect(store.getState().currentStep).toBe(step);
  });

  it('leaves the banner as plain text, with no button', () => {
    const banner = readFileSync(join(__dirname, '../components/SandboxBanner.tsx'), 'utf8');
    expect(banner).not.toContain('Pressable');
    expect(banner).not.toContain('onPress');
  });
});
