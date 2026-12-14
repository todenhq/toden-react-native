import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import { spacing } from '../config/theme';
import {
  TEST_RESULT_OPTIONS,
  testResultChoices,
  testResultTone,
  type TestResultChoice,
  type TestResultOption,
} from '../lib/testResult';
import { useText } from '../i18n/useText';
import { FloatingSheet } from './glass/FloatingSheet';
import { Icon } from './Icon';
import { useFlowState, useTheme, useVerificationStore } from './runtime';
import { AMBER_INK, AMBER_TINT } from './SandboxBanner';
import { SheetBody, SheetCard, SheetHero, SheetRadio, SheetRow, SheetTitle } from './SheetParts';
import { UiButton } from './UiButton';
import { UiText } from './Typography';

// ---------------------------------------------------------------------------
// The tester's "Test result" sheet (lib/testResult.ts), in Sandbox and
// Development when Core offers it. Continue on the flow's opening screen opens
// it while no pick was made this session (the store holds the move:
// testResultAsking); its Continue saves the pick and makes the move, and
// closing it (drag, close, back) leaves the tester on the screen.
//
// The house sheet: the flask in its rings, the title with the environment
// banner's amber "For testers" tag beside it, so it reads as a tool for
// whoever is testing, then the results as a grouped radio list and Continue.
// Which results, and the one selected when it opens, is the environment's
// (testResultChoices: Sandbox has no Real result and opens on Approved).
// ---------------------------------------------------------------------------

/**
 * The flow's one sheet: open while the store holds the opening step's Continue
 * (testResultAsking), or in change mode from the header's tester control
 * (testResultChanging: the current pick selected; Continue saves the new one
 * and the flow stays where it is). Closing it changes nothing.
 */
export function TestResultSheet(): React.ReactElement {
  const asking = useFlowState((s) => s.testResultAsking);
  const changing = useFlowState((s) => s.testResultChanging);
  const current = useFlowState((s) => s.testOutcome);
  const environment = useFlowState((s) => s.serverConfig.environment);
  const store = useVerificationStore();
  const choices = testResultChoices(environment);
  const open = asking || changing;
  return (
    <FloatingSheet visible={open} onClose={() => store.getState().dismissTestResult()}>
      <TestResultSheetBody
        choices={choices}
        open={open}
        current={changing ? current : undefined}
        onContinue={(pick) => store.getState().confirmTestResult(pick)}
      />
    </FloatingSheet>
  );
}

/** The sheet's content: its opening, the radio list and Continue. */
export function TestResultSheetBody({
  choices,
  open,
  current,
  onContinue,
}: {
  choices: readonly TestResultChoice[];
  open: boolean;
  /** The pick selected when it opens (change mode); left out, the environment's first. */
  current?: TestResultChoice;
  onContinue: (pick: TestResultChoice) => void;
}): React.ReactElement {
  const { colors, mode } = useTheme();
  const t = useText();
  const start = current !== undefined && choices.includes(current) ? current : (choices[0] ?? null);
  const [pick, setPick] = useState<TestResultChoice>(start);
  // Selected afresh each time it opens.
  useEffect(() => {
    if (open) setPick(start);
  }, [open, start]);
  const rows = choices.map((value) => TEST_RESULT_OPTIONS.find((o) => o.outcome === value)!);
  // The banner's ink is too dark to read as small text on a dark sheet.
  const tagInk = mode === 'dark' ? AMBER_INK_ON_DARK : AMBER_INK;
  const title = t('testResult.title');

  return (
    <SheetBody>
      <View style={{ marginBottom: spacing.lg }}>
        <SheetHero icon="flask" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm + 2, rowGap: spacing.xs, marginTop: spacing.md }}>
          <SheetTitle title={title} color={colors.textDark} accessibilityRole="header" />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, backgroundColor: AMBER_TINT, borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 2 }}>
            <Icon name="flask" size={12} color={tagInk} />
            <UiText variant="bodySmall" color={tagInk} style={{ fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' }}>
              {t('testResult.tag')}
            </UiText>
          </View>
        </View>
        <UiText variant="bodyMedium" color={colors.textSecondary} style={{ marginTop: spacing.xs }}>
          {t('testResult.body')}
        </UiText>
      </View>
      <SheetCard accessibilityRole="radiogroup" accessibilityLabel={title}>
        {rows.map((option, i) => (
          <SheetRow
            key={option.labelKey}
            first={i === 0}
            leading={<ResultTile option={option} />}
            title={t(option.labelKey)}
            selected={option.outcome === pick}
            accessibilityRole="radio"
            trailing={<SheetRadio on={option.outcome === pick} />}
            onPress={() => setPick(option.outcome)}
          />
        ))}
      </SheetCard>
      <View style={{ height: spacing.lg }} />
      <UiButton label={t('common.continue')} onPress={() => onContinue(pick)} />
    </SheetBody>
  );
}

/** A result's round tile: its icon in its own tint, never colour alone. */
function ResultTile({ option }: { option: TestResultOption }): React.ReactElement {
  const tint = useTestResultTint(option.outcome);
  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: `${tint}24`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={option.icon} size={20} color={tint} />
    </View>
  );
}

/**
 * A result's tint (lib/testResult.ts testResultTone), on the rows' tiles and
 * the header control's dot: green, amber, red, or neutral for Real result.
 */
export function useTestResultTint(outcome: TestResultChoice | undefined): string {
  const { colors, mode } = useTheme();
  switch (testResultTone(outcome)) {
    case 'success':
      return colors.success;
    case 'warning':
      return mode === 'dark' ? AMBER_INK_ON_DARK : AMBER_INK;
    case 'error':
      return colors.error;
    default:
      return colors.textSecondary;
  }
}

// Amber 400: 4.5:1 and more against the dark sheet, for the small tag text.
const AMBER_INK_ON_DARK = '#FBBF24';
