import React from 'react';
import { View } from 'react-native';

import { spacing } from '../config/theme';
import { useText } from '../i18n/useText';
import { leaveDescriptionKey } from '../lib/leaveConfirm';
import { FloatingSheet } from './glass/FloatingSheet';
import { useTheme } from './runtime';
import { UiButton } from './UiButton';
import { UiText } from './Typography';

/**
 * "Leave verification?", asked before the flow closes mid-verification
 * (lib/leaveConfirm.ts says when; components/leaveGuard.tsx opens it). The
 * house FloatingSheet: Keep going is the first and main answer, and the
 * sheet's own ways out (its X, the backdrop, a swipe down, Android's back)
 * all mean it. Leave closes the flow as its X always did. Nothing under the
 * sheet changes while it is up, so a live camera keeps running. A MIRROR of
 * the web SDK's components/LeaveConfirm.tsx.
 */
export function LeaveConfirmSheet({
  visible,
  resumable,
  onStay,
  onLeave,
  onDismiss,
}: {
  visible: boolean;
  /** Their progress is saved and they can come back to finish. */
  resumable: boolean;
  onStay: () => void;
  onLeave: () => void;
  /** iOS: the sheet has gone, so the flow may close (see leaveGuard). */
  onDismiss?: () => void;
}): React.ReactElement {
  const t = useText();
  const { colors } = useTheme();
  return (
    <FloatingSheet visible={visible} onClose={onStay} onDismiss={onDismiss} closeLabel={t('general.leave.stay')}>
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.lg }}>
        <UiText variant="heading3" color={colors.textDark} accessibilityRole="header" style={{ textAlign: 'center' }}>
          {t('general.leave.title')}
        </UiText>
        <UiText variant="bodyMedium" color={colors.textSecondary} style={{ textAlign: 'center', marginTop: spacing.xs }}>
          {t(leaveDescriptionKey(resumable))}
        </UiText>
        <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
          <UiButton label={t('general.leave.stay')} onPress={onStay} />
          <UiButton label={t('general.leave.confirm')} variant="ghost" labelColor={colors.error} onPress={onLeave} />
        </View>
      </View>
    </FloatingSheet>
  );
}
