import React from 'react';
import { View } from 'react-native';

import { spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { UiPulseLoader } from '../components/UiPulseLoader';
import { CheckPassedMark } from '../components/CheckPassedMark';

// ─── The one loading screen ─────────────────────────────────────────────────
//
// Every wait after the capture renders THIS, with copy from
// lib/result-copy.ts: the selfie upload, the submission and (on a flow that
// waits for its verdict) the status poll all show one loader under one title.
// Three screens with three sentences read as three things going wrong; one
// screen reads as the check running. A retry in flight swaps only the
// description, in the warning colour. `passed`: the check this screen waited
// on said yes, so the loader turns into the success tick for the hold
// (lib/check-passed-hold.ts) before the step moves on. Both sit in one
// fixed box, so the swap moves nothing under them.

/** The loader's box, which the tick takes over. */
const MARK_BOX = 80;

export function SubmittedWaiting({
  title,
  description,
  retrying = false,
  passed = false,
}: {
  title: string;
  description: string;
  retrying?: boolean;
  passed?: boolean;
}): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xl }}>
      <View style={{ width: MARK_BOX, height: MARK_BOX, alignItems: 'center', justifyContent: 'center' }}>
        {passed ? <CheckPassedMark /> : <UiPulseLoader size={MARK_BOX} />}
      </View>
      <View style={{ height: spacing.lg }} />
      <UiText variant="heading3" style={{ textAlign: 'center' }}>
        {title}
      </UiText>
      <View style={{ height: spacing.sm }} />
      <UiText
        variant="bodyMedium"
        color={retrying ? colors.warning : undefined}
        style={{ textAlign: 'center', paddingHorizontal: spacing.lg }}
      >
        {description}
      </UiText>
    </View>
  );
}
