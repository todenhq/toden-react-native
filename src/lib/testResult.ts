// ---------------------------------------------------------------------------
// The tester's "Test result" pick (2026-12-11).
//
// In Sandbox and Development a tester can choose how a verification ends:
// approved, in review or declined. Every step still runs; Core forces only the
// final result and fills it with test data. "Real result" (no pick) leaves the
// checks to decide, as before.
//
// Offered only where Core says so: it serves `testResultPicker: true` on GET
// /config and in the workflow and session config while the platform switch is
// on and the environment is not Production. The environment is Core's answer
// too (`/config`), never the key's prefix. Production never shows the card
// and never sends a pick, whatever the state holds. PURE.
// ---------------------------------------------------------------------------

import type { IconName } from '../components/icons/names';

/** The outcomes a tester can force, as Core spells them. */
export const TEST_OUTCOMES = ['approved', 'review', 'declined'] as const;
export type TestOutcome = (typeof TEST_OUTCOMES)[number];

/** The served config key that turns the card on, as Core spells it. */
export const TEST_RESULT_PICKER_KEY = 'testResultPicker';

/** Whether a value is one of the outcomes Core accepts. */
export function isTestOutcome(value: unknown): value is TestOutcome {
  return typeof value === 'string' && (TEST_OUTCOMES as readonly string[]).includes(value);
}

/** Whether one served value turns the card on: only an explicit true does. */
export function servedTestResultPickerOn(value: unknown): boolean {
  return value === true;
}

/** The parts of the server config the card reads. */
export interface TestResultPickerFacts {
  environment?: string | null;
  testResultPicker?: boolean;
}

/** Whether the tester card shows: Core offered it, in Sandbox or Development only. */
export function testResultPickerOffered(serverConfig: TestResultPickerFacts | null | undefined): boolean {
  if (serverConfig?.testResultPicker !== true) return false;
  return serverConfig.environment === 'SANDBOX' || serverConfig.environment === 'DEVELOPMENT';
}

/**
 * The submission's `testOutcome` field: the pick, only while the card is
 * offered. Nothing at all for "Real result", so the request is today's.
 */
export function testOutcomeField(
  serverConfig: TestResultPickerFacts | null | undefined,
  outcome: TestOutcome | null | undefined,
): { testOutcome?: TestOutcome } {
  if (!outcome || !testResultPickerOffered(serverConfig)) return {};
  return { testOutcome: outcome };
}

/** A saved pick read back on resume: an outcome, or null for anything else. */
export function restoredTestOutcome(raw: unknown): TestOutcome | null {
  return isTestOutcome(raw) ? raw : null;
}

/** One choice on the sheet. `outcome: null` is "Real result". */
export interface TestResultOption {
  outcome: TestOutcome | null;
  labelKey: string;
  icon: IconName;
}

/** How each choice is drawn, in order. Which are offered is testResultChoices'. */
export const TEST_RESULT_OPTIONS: readonly TestResultOption[] = [
  { outcome: null, labelKey: 'testResult.option.real', icon: 'circle-dashed' },
  { outcome: 'approved', labelKey: 'testResult.option.approved', icon: 'circle-check' },
  { outcome: 'review', labelKey: 'testResult.option.review', icon: 'circle-help' },
  { outcome: 'declined', labelKey: 'testResult.option.declined', icon: 'circle-x' },
];

/** The text key of a picked outcome's label, for the banner's indicator. */
export function testOutcomeLabelKey(outcome: TestOutcome): string {
  return TEST_RESULT_OPTIONS.find((option) => option.outcome === outcome)!.labelKey;
}

/** One choice on the Test result sheet: an outcome, or null for Real result. */
export type TestResultChoice = TestOutcome | null;

/**
 * The sheet's choices for the environment Core reported, the first being the
 * one selected when it opens (user, 2026-12-12). Sandbox runs on test data
 * whose real result means nothing, so it offers only the three outcomes and
 * opens on Approved; Development keeps Real result, first and selected.
 */
export function testResultChoices(environment: string | null | undefined): readonly TestResultChoice[] {
  return environment === 'SANDBOX' ? TEST_OUTCOMES : [null, ...TEST_OUTCOMES];
}

/**
 * Whether the tester has answered the sheet for this environment. Real result
 * is not a choice in Sandbox, so a saved or resumed Real result there counts as
 * no pick and Continue asks again.
 */
export function testResultPickMade(
  environment: string | null | undefined,
  chosen: boolean,
  outcome: TestOutcome | null | undefined,
): boolean {
  if (!chosen) return false;
  return testResultChoices(environment).includes(isTestOutcome(outcome) ? outcome : null);
}

/**
 * Whether Continue on the opening step opens the Test result sheet first:
 * the picker is offered and no pick was made this session.
 */
export function testResultAskDue(state: {
  serverConfig: TestResultPickerFacts | null | undefined;
  testOutcomeChosen: boolean;
  testOutcome: TestOutcome | null;
}): boolean {
  if (!testResultPickerOffered(state.serverConfig)) return false;
  return !testResultPickMade(state.serverConfig?.environment, state.testOutcomeChosen, state.testOutcome);
}

/**
 * Whether the header's tester control (the flask with a dot) shows, to change
 * the pick: the picker is offered, the tester has picked, and nothing is
 * submitted yet (not on the submitted or result screen).
 */
export function testResultControlShown(flow: {
  serverConfig: TestResultPickerFacts | null | undefined;
  testOutcomeChosen: boolean;
  testOutcome: TestOutcome | null;
  submitted: boolean;
}): boolean {
  if (flow.submitted || !testResultPickerOffered(flow.serverConfig)) return false;
  return testResultPickMade(flow.serverConfig?.environment, flow.testOutcomeChosen, flow.testOutcome);
}

/** How a result is tinted: on the sheet's rows and on the header control's dot. */
export type TestResultTone = 'success' | 'warning' | 'error' | 'neutral';

/** A result's tint: green Approved, amber In review, red Declined, neutral Real result. */
export function testResultTone(outcome: TestOutcome | null | undefined): TestResultTone {
  if (outcome === 'approved') return 'success';
  if (outcome === 'review') return 'warning';
  if (outcome === 'declined') return 'error';
  return 'neutral';
}

/**
 * Whether the chip step skips the real chip read and plays a successful one
 * (user, 2026-12-12: "on sandbox, the NFC scan should be mocked"). Sandbox:
 * always, its results are test data. Development: only while the tester's pick
 * is sent (Approved, In review or Declined), since only then is the result
 * simulated; Real result, no pick or the picker off read the chip for real.
 * Production: never. Core refuses a simulated chip anywhere else.
 */
export function chipReadMocked(
  serverConfig: TestResultPickerFacts | null | undefined,
  outcome: TestOutcome | null | undefined,
): boolean {
  if (serverConfig?.environment === 'SANDBOX') return true;
  if (serverConfig?.environment !== 'DEVELOPMENT') return false;
  return testOutcomeField(serverConfig, outcome).testOutcome !== undefined;
}

/**
 * The submission's `chip` field: `{ simulated: true }` after a mocked chip
 * read, while it may still be mocked, and never beside a real read.
 */
export function simulatedChipField(state: {
  serverConfig: TestResultPickerFacts | null | undefined;
  testOutcome: TestOutcome | null;
  chipSimulated: boolean;
  chipData: unknown;
}): { chip?: { simulated: true } } {
  if (!state.chipSimulated || state.chipData || !chipReadMocked(state.serverConfig, state.testOutcome)) return {};
  return { chip: { simulated: true } };
}
