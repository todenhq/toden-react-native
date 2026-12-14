import React, { useEffect } from 'react';
import { AccessibilityInfo, Platform, View } from 'react-native';

import { spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { DrawnCheck } from '../components/DrawnCheck';
import { verifiedKey } from '../lib/contact-code-screen';
import { useText } from '../i18n/useText';
import { successHaptic } from '../services/haptics';

/**
 * The contact step's confirmed state, in place of the code screen for the
 * beat before the flow moves on (screens/useVerifiedBeat.ts): the drawn check
 * and "Number confirmed" or "Email confirmed", said once (Android's polite
 * live region, iOS's announcement), with a success haptic. Mirrors the web SDK's and Flutter's.
 */
export function ContactVerifiedBeat({ channel }: { channel: 'email' | 'phone' }): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const line = t(verifiedKey(channel));
  useEffect(() => {
    successHaptic();
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(line);
    // Said once, when the state appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View testID="contact-verified-beat" style={{ alignItems: 'center', paddingVertical: spacing.lg, gap: spacing.md }}>
      <DrawnCheck />
      <View accessibilityLiveRegion="polite">
        <UiText variant="heading3" color={colors.textDark} style={{ textAlign: 'center' }}>
          {line}
        </UiText>
      </View>
    </View>
  );
}
