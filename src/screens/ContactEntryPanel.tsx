import React from 'react';
import { View } from 'react-native';

import { spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { UiAlert } from '../components/UiAlert';
import { StaggerIn } from '../components/StaggerIn';
import { AskHero } from './BackgroundAskParts';
import { ContactDestinationField } from './ContactDestinationField';
import { ContactSendByRow } from './ContactSendByRow';
import type { PhoneOtpChannel } from '../config/contact';
import { useText } from '../i18n/useText';

// ---------------------------------------------------------------------------
// The first half of the contact step: where to send the code, and (when the
// number's country is offered more than one channel) the "Send the code by"
// row that names how, with Change (screens/ContactSendByRow.tsx).
//
// Laid out as the code screen is (screens/ContactCodeStep.tsx, user
// 2026-12-13): spacing.md, the hero (the phone or the envelope) beside the
// title and what the code is for, then spacing.lg, the field (Sandbox and
// Development keep their one test indicator, the field's Test data control),
// then spacing.lg and the "Send the code by" row as one grouped-card row. Composed as one widget so the step has a
// single child per phase. Split from ContactVerificationStep (200-line rule);
// mirrors Flutter's ContactEntryPanel.
// ---------------------------------------------------------------------------

export function ContactEntryPanel({
  isEmail,
  recovery,
  email,
  onEmailChange,
  onPhoneChange,
  phoneValue,
  defaultCountry,
  geoCountry,
  error,
  liveError = null,
  disabled,
  offeredChannels,
  via,
  onPickChannel,
  onCountryChange,
  copy,
}: {
  isEmail: boolean;
  /** Entered via submit recovery: the server refused this channel's proof. */
  recovery: boolean;
  email: string;
  onEmailChange: (value: string) => void;
  onPhoneChange: (value: { e164: string; isValid: boolean }) => void;
  /** The number the phone field opens on (E.164). */
  phoneValue?: string;
  defaultCountry?: string;
  geoCountry?: string | null;
  error: string | null;
  /** A send limit's countdown, shown in place of `error` (screens/useSendWait.ts). */
  liveError?: string | null;
  disabled: boolean;
  /** The channels Core serves for the number, WhatsApp first; the row shows for two or more. */
  offeredChannels: PhoneOtpChannel[];
  via: PhoneOtpChannel;
  onPickChannel: (channel: PhoneOtpChannel) => void;
  /** The phone field's dial-code country, as it opens and whenever it changes. */
  onCountryChange?: (country: string) => void;
  /** The title and what the code is for (config/contact.ts contactEntryCopy). */
  copy?: { title: string; intro: string };
}): React.ReactElement {
  const t = useText();
  const { colors } = useTheme();
  return (
    <>
      <View style={{ height: spacing.md }} />
      {/* The hero beside the title and its line, on one row, as on the code screen. */}
      <StaggerIn>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <AskHero icon={isEmail ? 'mail' : 'smartphone'} />
          <View style={{ flex: 1 }}>
            {copy ? (
              <>
                <UiText variant="heading2" accessibilityRole="header">
                  {copy.title}
                </UiText>
                <View style={{ height: spacing.xs }} />
                <UiText variant="bodyMedium" color={colors.textSecondary}>
                  {copy.intro}
                </UiText>
              </>
            ) : null}
          </View>
        </View>
      </StaggerIn>
      {recovery && (
        <>
          <View style={{ height: spacing.lg }} />
          <UiAlert
            variant="warning"
            title={t('contact.recovery.title')}
            message={t(isEmail ? 'contact.email.recovery' : 'contact.phone.recovery')}
          />
        </>
      )}
      <View style={{ height: spacing.lg }} />
      <StaggerIn delayMs={240}>
        <ContactDestinationField
          isEmail={isEmail}
          email={email}
          onEmailChange={onEmailChange}
          onPhoneChange={onPhoneChange}
          phoneValue={phoneValue}
          defaultCountry={defaultCountry}
          geoCountry={geoCountry}
          error={error}
          liveError={liveError}
          disabled={disabled}
          onCountryChange={onCountryChange}
        />
        {offeredChannels.length > 1 ? <View style={{ height: spacing.lg }} /> : null}
        <ContactSendByRow offered={offeredChannels} via={via} disabled={disabled} onPick={onPickChannel} />
      </StaggerIn>
    </>
  );
}
