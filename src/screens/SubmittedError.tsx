import React from 'react';
import { View } from 'react-native';

import { spacing } from '../config/theme';
import type { VerificationError } from '../types/verification';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { UiButton } from '../components/UiButton';
import { UiAlert } from '../components/UiAlert';
import { Icon } from '../components/Icon';
import { Badge } from './SubmittedBadge';
import { useText } from '../i18n/useText';

// The submitted step's error screen (split from SubmittedStep, 200-line
// rule). `onRetry` is null when the failure is not recoverable in-flow (an
// exhausted balance, a refused key); the step decides, this only renders.
// `onGoBack` is back to the step that can fix a refusal
// (lib/submit-recovery.ts). When present it is the primary action beside an
// outline Close: the application is not lost, only incomplete, and closing
// would throw it away. Mirrors Flutter's ErrorView and the web SDK's
// SubmitErrorScreen.

/** The title's text key, by error code. */
const ERROR_TITLES: Record<string, string> = {
  insufficient_credits: 'result.error.title.insufficientCredits',
  invalid_api_key: 'result.error.title.invalidApiKey',
  feature_disabled: 'result.error.title.featureDisabled',
  upload_failed: 'result.error.title.uploadFailed',
  network_error: 'result.error.title.network',
  session_cancelled: 'general.sessionCancelled.title',
  session_declined: 'general.sessionDeclined.title',
  already_verified: 'general.alreadyVerified.title',
  verification_pending: 'general.verificationPending.title',
};

export function SubmittedError({
  error,
  onRetry,
  onClose,
  onGoBack = null,
}: {
  error: VerificationError;
  onRetry: (() => void) | null;
  onClose: () => void;
  onGoBack?: (() => void) | null;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const title = t(ERROR_TITLES[error.code] ?? 'result.error.title');
  return (
    <View style={{ flex: 1, justifyContent: 'space-between' }}>
      <View style={{ alignItems: 'center' }}>
        <View style={{ height: spacing.xl }} />
        <Badge bg={colors.errorBg} border={`${colors.error}4D`}>
          <Icon name="alert" size={44} color={colors.error} />
        </Badge>
        <View style={{ height: spacing.lg }} />
        <UiText variant="heading1" style={{ textAlign: 'center' }}>
          {title}
        </UiText>
        <View style={{ height: spacing.md }} />
        <View style={{ width: '100%', paddingHorizontal: spacing.md }}>
          <UiAlert variant="error" title={t('result.error.whatHappened')} message={error.message} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        {onRetry ? (
          <View style={{ flex: 1 }}>
            <UiButton label={t('result.error.tryAgainButton')} variant="outline" leadingIcon="refresh" onPress={onRetry} />
          </View>
        ) : null}
        {onGoBack ? (
          <>
            <View style={{ flex: 1 }}>
              <UiButton label={t('common.close')} variant="outline" onPress={onClose} />
            </View>
            <View style={{ flex: 1 }}>
              <UiButton label={t('result.error.goBackButton')} leadingIcon="back" onPress={onGoBack} />
            </View>
          </>
        ) : (
          <View style={{ flex: 1 }}>
            <UiButton label={t('common.close')} onPress={onClose} />
          </View>
        )}
      </View>
    </View>
  );
}
