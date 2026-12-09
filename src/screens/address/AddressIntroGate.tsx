import React from 'react';
import { View } from 'react-native';

import { spacing } from '../../config/theme';
import { useFlowState, useVerificationConfig, useVerificationStore, useTheme } from '../../components/runtime';
import { UiText } from '../../components/Typography';
import { UiButton } from '../../components/UiButton';
import { StaggerIn } from '../../components/StaggerIn';
import { AskHero, AskReasons, type AskReason } from '../BackgroundAskParts';
import { IntroDisclosures } from './IntroDisclosures';
import type { VerificationStep } from '../../types/config';
import { useText } from '../../i18n/useText';
import type { TextFn } from '../../i18n/types';
import { presenceOn } from '../../config/presenceOn';

// ---------------------------------------------------------------------------
// The presence "how it works" screen, shown ONCE before the address flow's
// first step. Drawn from the same parts as the chip intro and the
// address-monitoring ask (BackgroundAskParts), so the flow's explainers read
// as one family.
//
// The underlying step still does its mount work behind this gate: the
// current-fix prefetch starts while the primer is on screen, so by the time
// "Continue" is tapped the fix is usually already in hand and the pin lands with
// no hesitation. Only the APPLY waits.
// ---------------------------------------------------------------------------

// The second milestone's caption depends on which tier the org runs. With
// background geofencing on, the "allow all the time" prompt is coming, and
// OkHi's integration guidance is to say so ONCE, up front, beside the
// education — not to surprise the person with it after capture.
const reasonsFor = (background: boolean, t: TextFn): AskReason[] => [
  { icon: 'map-pin-house', title: t('address.intro.step1.title'), caption: t('address.intro.step1.caption') },
  {
    icon: 'radar',
    title: t('address.intro.step2.title'),
    caption: t(background ? 'address.intro.step2.caption.background' : 'address.intro.step2.caption'),
  },
  { icon: 'bell-ring', title: t('address.intro.step3.title'), caption: t('address.intro.step3.caption') },
];

/**
 * The gate for `step`, or null when it should not show. Returning the element
 * (rather than a boolean) keeps the decision and the screen in one place: a
 * step renders `gate ?? its own body`.
 */
export function useAddressIntroGate(step: VerificationStep, firstStep: VerificationStep): React.ReactElement | null {
  const config = useVerificationConfig();
  const store = useVerificationStore();
  const { colors } = useTheme();
  const t = useText();
  const seen = useFlowState((s) => s.addressIntroSeen);
  const presence = presenceOn(config.addressCollection);
  // Background monitoring is on unless the workflow turns it off.
  const background = config.addressCollection?.presence?.background !== false;

  if (step !== firstStep || !presence || seen) return null;

  // Laid out as the chip intro is (nfc/NfcIntro.tsx; user, 2026-12-02): the
  // hero in its soft rings, a title, the three steps as one grouped card,
  // then the disclosures and the button, coming in one after another.
  return (
    <View style={{ gap: spacing.lg }}>
      <View>
        <View style={{ height: spacing.md }} />
        <StaggerIn>
          <AskHero icon="map-pin-check" />
        </StaggerIn>
        <View style={{ height: spacing.md }} />
        <StaggerIn delayMs={120}>
          <UiText variant="heading2" accessibilityRole="header">
            {t('address.intro.title')}
          </UiText>
          <View style={{ height: spacing.xs }} />
          <UiText variant="bodyMedium" color={colors.textSecondary}>
            {t('address.intro.description')}
          </UiText>
        </StaggerIn>
        <View style={{ height: spacing.lg }} />
        <StaggerIn delayMs={240}>
          <AskReasons reasons={reasonsFor(background, t)} numbered />
        </StaggerIn>
      </View>

      <StaggerIn delayMs={360}>
        <IntroDisclosures background={background} />
        <View style={{ height: spacing.lg }} />
        <UiButton label={t('address.intro.start')} onPress={() => store.getState().markAddressIntroSeen()} />
      </StaggerIn>
    </View>
  );
}
