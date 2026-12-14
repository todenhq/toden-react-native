import React from 'react';

import { TEST_RESULT_OPTIONS, testResultControlShown } from '../lib/testResult';
import { useText } from '../i18n/useText';
import { GlassIconButton } from './GlassIconButton';
import { useFlowState, useVerificationStore } from './runtime';
import { useTestResultTint } from './TestResultSheet';
import type { VerificationState } from '../store/state';

// ---------------------------------------------------------------------------
// The tester's control in the header's capsule (2026-12-12): the flask, as on
// the Test result sheet's hero, with a dot at its corner in the pick's tint
// (green Approved, amber In review, red Declined, neutral Real result; the
// sheet's rows wear the same). It opens the sheet in change mode. Shown only
// while the picker is offered, after a pick, before the submission
// (lib/testResult.ts testResultControlShown). The header is gone over a
// full-screen camera, and the control with it. The same button as its
// neighbours, so the same size, hit area and pressed state.
// ---------------------------------------------------------------------------

/** Whether the header shows the tester control. */
export function useTestResultControlShown(): boolean {
  return useFlowState((s: VerificationState) =>
    testResultControlShown({
      serverConfig: s.serverConfig,
      testOutcomeChosen: s.testOutcomeChosen,
      testOutcome: s.testOutcome,
      submitted: s.currentStep === 'submitted' || s.cancelled !== null || s.declined !== null || s.repeatRefused !== null,
    }),
  );
}

export function TestResultControl({ plain }: { plain: boolean }): React.ReactElement {
  const outcome = useFlowState((s: VerificationState) => s.testOutcome);
  const store = useVerificationStore();
  const t = useText();
  const tint = useTestResultTint(outcome);
  const option = TEST_RESULT_OPTIONS.find((o) => o.outcome === outcome) ?? TEST_RESULT_OPTIONS[0]!;
  return (
    <GlassIconButton
      icon="flask"
      onPress={() => store.getState().changeTestResult()}
      plain={plain}
      dot={tint}
      accessibilityLabel={t('testResult.change', { result: t(option.labelKey) })}
    />
  );
}
