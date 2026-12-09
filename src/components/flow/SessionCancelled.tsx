import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';

import { spacing } from '../../config/theme';
import { useTheme } from '../runtime';
import { UiText } from '../Typography';
import { UiButton } from '../UiButton';
import { Icon } from '../Icon';
import { VerificationSheet } from '../VerificationSheet';
import { useText } from '../../i18n/useText';
import { CANCELLED_MESSAGE_KEY, CANCELLED_TITLE_KEY } from '../../lib/session-cancelled';
import { safeReportError } from '../../services/errors';
import { VerificationError } from '../../types/verification';

/**
 * Fire `onError` with `session_cancelled` ONCE, the first time the run is
 * marked cancelled, whichever call learned it (session start, a progress save,
 * the submission or the status poll).
 */
export function useReportCancellation(
  cancelled: { message: string } | null,
  onError: ((error: VerificationError) => void) | undefined,
): void {
  const reportedRef = useRef(false);
  useEffect(() => {
    if (!cancelled || reportedRef.current) return;
    reportedRef.current = true;
    safeReportError(onError, new VerificationError('session_cancelled', cancelled.message));
  }, [cancelled, onError]);
}

/**
 * The organisation (or Myaza support) cancelled this verification session.
 *
 * Terminal by design, like the submitted error screens: the server refuses to
 * reopen or restart a cancelled session until an admin uncancels it, so no
 * Try again is offered. The only action is Close. The org's brand bar stays,
 * since this is the org's verification and the person should know whose.
 * The consumer is told through `onError` (`session_cancelled`) by the flow.
 */
export function SessionCancelled({
  message,
  onClose,
}: {
  message?: string | null;
  onClose: () => void;
}): React.ReactElement {
  const t = useText();
  return <SessionEnded title={t(CANCELLED_TITLE_KEY)} body={message || t(CANCELLED_MESSAGE_KEY)} onClose={onClose} />;
}

/** The badge's mood: error for an ending, success or neutral for a refused repeat. */
export type SessionEndedTone = 'error' | 'success' | 'neutral';

/**
 * The terminal screen a session the server will no longer accept ends on
 * (cancelled, declined, a refused repeat): the badge, a title, the reason and
 * one button that closes the flow. The badge pairs its colour with a glyph and
 * the title says the outcome in words, so colour is never the only signal.
 */
export function SessionEnded({
  title,
  body,
  onClose,
  tone = 'error',
  actionLabel,
}: {
  title: string;
  body: string;
  onClose: () => void;
  tone?: SessionEndedTone;
  actionLabel?: string;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  // Neutral follows the organisation's own primary colour (appearance tokens).
  const badge =
    tone === 'success'
      ? { fg: colors.success, icon: 'circle-check' as const }
      : tone === 'neutral'
        ? { fg: colors.primary, icon: 'timer' as const }
        : { fg: colors.error, icon: 'circle-x' as const };
  return (
    <VerificationSheet title="" onClose={onClose}>
      {/* Flutter's blocking screen, exactly: one group centred in the sheet
          (an 80px circle at the tone colour's 10%, a 40px icon, 24px between
          blocks, 4px within the text) with Close right under the words, not
          pushed to the bottom. */}
      <View style={{ flex: 1, justifyContent: 'center', paddingVertical: spacing.xl }}>
        <View style={{ alignItems: 'center' }}>
          <View
            style={{
              width: 80,
              height: 80,
              borderRadius: 40,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: `${badge.fg}1A`,
            }}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Icon name={badge.icon} size={40} color={badge.fg} />
          </View>
        </View>
        <View style={{ height: spacing.lg }} />
        <UiText variant="heading2" style={{ textAlign: 'center' }} accessibilityRole="header">
          {title}
        </UiText>
        <View style={{ height: spacing.xs }} />
        <UiText variant="bodyMedium" color={colors.textSecondary} style={{ textAlign: 'center' }}>
          {body}
        </UiText>
        <View style={{ height: spacing.lg }} />
        <UiButton label={actionLabel ?? t('common.close')} onPress={onClose} />
      </View>
    </VerificationSheet>
  );
}
