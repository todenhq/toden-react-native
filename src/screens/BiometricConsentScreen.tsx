import React from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { UiButton } from '../components/UiButton';
import { UiAlert } from '../components/UiAlert';
import { StaggerIn } from '../components/StaggerIn';
import { Icon, type IconName } from '../components/Icon';
import type { BiometricConsentCopy } from '../lib/biometricConsent';
import { AskHero } from './BackgroundAskParts';

/** One glyph per paragraph: what is collected, why, who sees it, how long it is kept. */
const PARAGRAPH_ICONS: readonly IconName[] = ['scan-face', 'shield', 'building-2', 'timer'];

/**
 * The biometric consent screen, before the flow's first face capture when the
 * server says this session must ask (screens/BiometricConsentGate.tsx). Laid
 * out as the chip intro is (nfc/NfcIntro.tsx): the face in two soft rings, the
 * title, the text as one soft grouped card, then the policy link and ONE
 * button. No checkbox and no decline: agreeing is the only action, and the
 * flow's own close is the way out.
 */
export function BiometricConsentScreen({
  copy,
  policyUrl,
  sending,
  errorMessage,
  onAgree,
}: {
  copy: BiometricConsentCopy;
  policyUrl: string | null;
  sending: boolean;
  /** A failed agreement, retryable with the same button. */
  errorMessage: string | null;
  onAgree: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const openPolicy = () => {
    if (policyUrl) void Linking.openURL(policyUrl).catch(() => undefined);
  };
  return (
    <View style={{ gap: spacing.lg }}>
      <View>
        <View style={{ height: spacing.md }} />
        <StaggerIn>
          <AskHero icon="scan-face" />
        </StaggerIn>
        <View style={{ height: spacing.md }} />
        <StaggerIn delayMs={120}>
          <UiText variant="heading2" accessibilityRole="header">
            {copy.title}
          </UiText>
        </StaggerIn>
        <View style={{ height: spacing.lg }} />
        <StaggerIn delayMs={240}>
          <View style={{ borderRadius: radius.lg, backgroundColor: colors.surfaceSoft, overflow: 'hidden' }}>
            {copy.paragraphs.map((paragraph, i) => (
              <View
                key={i}
                style={{
                  flexDirection: 'row',
                  gap: spacing.md,
                  alignItems: 'center',
                  padding: spacing.md,
                  borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth,
                  borderTopColor: colors.border,
                }}
              >
                <View
                  importantForAccessibility="no"
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: radius.full,
                    backgroundColor: `${colors.primary}24`,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name={PARAGRAPH_ICONS[i] ?? 'info'} size={20} color={colors.primary} />
                </View>
                <UiText variant="bodyMedium" style={{ flex: 1 }}>
                  {paragraph}
                </UiText>
              </View>
            ))}
          </View>
        </StaggerIn>
      </View>

      <StaggerIn delayMs={360}>
        {policyUrl ? (
          <UiText
            variant="bodyMedium"
            color={colors.primary}
            accessibilityRole="link"
            onPress={openPolicy}
            style={{ fontWeight: '600', paddingVertical: spacing.sm, marginBottom: spacing.sm }}
          >
            {copy.policyLink}
          </UiText>
        ) : null}
        {errorMessage ? (
          <View style={{ marginBottom: spacing.md }} accessibilityLiveRegion="polite">
            <UiAlert variant="error" title={errorMessage} />
          </View>
        ) : null}
        <UiButton label={copy.agree} onPress={onAgree} loading={sending} />
      </StaggerIn>
    </View>
  );
}
