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

// The submitted step's error screen (split from SubmittedStep, 200-line
// rule). `onRetry` is null when the failure is not recoverable in-flow (an
// exhausted balance, a refused key); the step decides, this only renders.
// `onGoBack` is back to the step that can fix a refusal
// (lib/submit-recovery.ts). When present it is the primary action beside an
// outline Close: the application is not lost, only incomplete, and closing
// would throw it away. Mirrors Flutter's ErrorView and the web SDK's
// SubmitErrorScreen.

const ERROR_TITLES: Record<string, string> = {
  insufficient_credits: 'Credits Exhausted',
  invalid_api_key: 'Authentication Failed',
  feature_disabled: 'Verification Unavailable',
  upload_failed: 'Upload Failed',
  network_error: 'Connection Failed',
  session_cancelled: 'This verification was cancelled',
  session_declined: 'This verification has ended',
  already_verified: "You're already verified",
  verification_pending: "We're still checking your details",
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
  const title = ERROR_TITLES[error.code] ?? 'Submission Failed';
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
          <UiAlert variant="error" title="What happened" message={error.message} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        {onRetry ? (
          <View style={{ flex: 1 }}>
            <UiButton label="Try Again" variant="outline" leadingIcon="refresh" onPress={onRetry} />
          </View>
        ) : null}
        {onGoBack ? (
          <>
            <View style={{ flex: 1 }}>
              <UiButton label="Close" variant="outline" onPress={onClose} />
            </View>
            <View style={{ flex: 1 }}>
              <UiButton label="Go back" leadingIcon="back" onPress={onGoBack} />
            </View>
          </>
        ) : (
          <View style={{ flex: 1 }}>
            <UiButton label="Close" onPress={onClose} />
          </View>
        )}
      </View>
    </View>
  );
}
