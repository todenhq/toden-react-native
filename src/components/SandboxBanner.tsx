import React from 'react';
import { View } from 'react-native';

import { spacing } from '../config/theme';
import type { VerificationState } from '../store/state';
import { useFlowState } from './runtime';
import { Icon } from './Icon';
import { UiText } from './Typography';
import { useText } from '../i18n/useText';
import { testOutcomeLabelKey, testResultPickerOffered } from '../lib/testResult';

/**
 * "You are not in production" strip, shown above the sheet's header.
 *
 * A sandbox flow is pixel-identical to a live one, which is the point — you are
 * testing the real thing — and also the hazard: screenshots get mistaken for
 * production incidents, testers wonder why a real passport was rejected, and a
 * `pk_test_` key shipped to production looks like it works right up until
 * nobody is actually verified.
 *
 * Environment comes from the SERVER (`/config`), not the API key prefix. Hosted
 * sessions authenticate with an `hs_` handoff token that carries no environment
 * slot, so key-sniffing would leave exactly the surface an end user sees
 * unlabelled.
 *
 * DEVELOPMENT is labelled too, and differently: it runs the real pipeline
 * against staging provider credentials, so "test data only" would be a lie
 * there. 1:1 with the web and Flutter SDKs.
 */
/**
 * Whether the banner will render. The sheet needs this to decide who owns the
 * safe-area top inset: the banner sits ABOVE the header, so when it shows it is
 * the topmost element and must clear the status bar itself — otherwise the
 * header pads for an inset the banner already crossed, and the strip is drawn
 * under the clock on Android's edge-to-edge modals.
 */
export function useSandboxBannerVisible(): boolean {
  const environment = useFlowState((s: VerificationState) => s.serverConfig.environment);
  return environment === 'SANDBOX' || environment === 'DEVELOPMENT';
}

export function SandboxBanner({
  topInset = 0,
}: {
  /** Safe-area top inset to absorb, when the banner is the topmost element. */
  topInset?: number;
}): React.ReactElement | null {
  const environment = useFlowState((s: VerificationState) => s.serverConfig.environment);
  // The tester's "Test result" pick, said here so it is never forgotten that
  // it is on (lib/testResult.ts). It takes the note's place, keeping one line.
  const testOutcome = useFlowState((s: VerificationState) =>
    testResultPickerOffered(s.serverConfig) ? s.testOutcome : null,
  );
  const t = useText();
  if (environment !== 'SANDBOX' && environment !== 'DEVELOPMENT') return null;

  const sandbox = environment === 'SANDBOX';

  return (
    <View
      accessibilityRole="alert"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.xs + 2,
        // Amber, not the brand colour: this is an out-of-band status about the
        // session, and the org's palette would read as part of their flow.
        backgroundColor: AMBER_TINT,
        paddingHorizontal: spacing.md,
        // The tint extends up through the status bar so the strip reads as one
        // band rather than floating below a bare gap.
        paddingTop: topInset + spacing.xs + 2,
        paddingBottom: spacing.xs + 2,
      }}
    >
      {/* Flask, not an alert mark: nothing is wrong — this is a statement about
          WHICH environment you are in ("test environment", "test data only").
          An alert glyph reads as a fault and sends testers hunting for one.
          Same lucide icon the web SDK uses; Flutter mirrors it with
          Icons.science_outlined. */}
      <Icon name="flask" size={13} color={AMBER_INK} />
      <UiText
        variant="bodySmall"
        color={AMBER_INK}
        style={{ fontSize: 11, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' }}
      >
        {sandbox ? t('general.sandboxBanner.sandbox') : t('general.sandboxBanner.development')}
      </UiText>
      {testOutcome ? (
        <UiText variant="bodySmall" color={AMBER_INK} style={{ fontSize: 11, fontWeight: '600', flexShrink: 1 }}>
          {t('testResult.indicator', { result: t(testOutcomeLabelKey(testOutcome)) })}
        </UiText>
      ) : (
        <UiText variant="bodySmall" color={AMBER_INK} style={{ fontSize: 11, flexShrink: 1 }}>
          {sandbox ? t('general.sandboxBanner.sandboxNote') : t('general.sandboxBanner.developmentNote')}
        </UiText>
      )}
    </View>
  );
}

// Fixed rather than themed: the strip must read identically in light and dark,
// and it deliberately does not belong to the org's palette.
// Shared with the tester's "Test result" sheet (TestResultSheet.tsx).
export const AMBER_TINT = 'rgba(245, 158, 11, 0.18)';
export const AMBER_INK = '#B45309';
