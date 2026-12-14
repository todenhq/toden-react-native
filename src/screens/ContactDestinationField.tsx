import React from 'react';
import { View } from 'react-native';

import { spacing } from '../config/theme';
import { useTheme, useVerificationConfig } from '../components/runtime';
import { isScopedBusiness } from '../lib/scope';
import { businessKey } from '../i18n/business-variants';
import { UiText } from '../components/Typography';
import { UiInput } from '../components/UiInput';
import { FieldLabel } from '../components/UiField';
import { PhoneNumberInput } from '../components/PhoneNumberInput';
import { useText } from '../i18n/useText';
import { useAnnouncement, useFilledAfterSettle } from './contactAnnounce';
import { useContactTestData } from './useContactTestData';
import { ContactWaitWords } from './ContactWaitWords';

/**
 * "Where should we send it": an email field, or the dial-code phone input that
 * formats nationally and emits E.164. Mirrors the web SDK's component of the
 * same name and Flutter's ContactDestinationField.
 *
 * A first-send refusal is spoken (round 3, M5R2-04), as the code panel's
 * alert is (A1): the phone line sits in an assertive live region mounted
 * empty with the field (Android) and is announced on iOS. The email error is
 * drawn inside UiInput, where a live region would also read the typing, so it
 * is announced on both platforms instead. Nothing changes on screen.
 */
export function ContactDestinationField({
  isEmail,
  email,
  onEmailChange,
  onPhoneChange,
  phoneValue,
  defaultCountry,
  geoCountry,
  error,
  liveError = null,
  disabled,
  onCountryChange,
}: {
  isEmail: boolean;
  email: string;
  onEmailChange: (value: string) => void;
  onPhoneChange: (value: { e164: string; isValid: boolean }) => void;
  /** The number the field opens on (E.164), e.g. the one the organisation passed. */
  phoneValue?: string;
  defaultCountry?: string;
  /** The visitor's IP country, pinned to the top of the dial-code picker. */
  geoCountry?: string | null;
  error: string | null;
  /** A send limit's countdown: shown in place of `error`, which is what is heard (screens/ContactWaitWords.tsx). */
  liveError?: string | null;
  disabled?: boolean;
  /** The dial-code country the phone field shows, as it opens and whenever it changes (the channel row follows it). */
  onCountryChange?: (country: string) => void;
}): React.ReactElement {
  const t = useText();
  // A scoped business workflow asks for the company's contact details.
  const config = useVerificationConfig();
  const scopedBusiness = isScopedBusiness(config);
  const filled = useFilledAfterSettle();
  useAnnouncement(error, error, isEmail ? ['ios', 'android'] : ['ios']);

  // The tester's Test data beside the label, in Sandbox and Development (screens/useContactTestData.tsx).
  const testData = useContactTestData({ isEmail, email, phoneValue, onEmailChange, onPhoneChange });

  if (isEmail) {
    return (
      <UiInput
        label={t(businessKey('contact.email.label', scopedBusiness))}
        required
        value={email}
        onChangeText={onEmailChange}
        placeholder={t('contact.email.placeholder')}
        keyboardType="email-address"
        autoCapitalize="none"
        error={error}
        editable={!disabled}
        autoFocus
        inputRef={testData.emailField}
        labelAccessory={testData.accessory}
      />
    );
  }

  return (
    <View>
      {/* The label convention: required plain, spoken "Required", 10 to the field. */}
      {testData.accessory ? (
        // The Test data control at the end of the label row, as UiInput lays it out.
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 10 }}>
          <View style={{ flex: 1 }}>
            <FieldLabel label={t(businessKey('contact.phone.label', scopedBusiness))} required gap={0} />
          </View>
          {testData.accessory}
        </View>
      ) : (
        <FieldLabel label={t(businessKey('contact.phone.label', scopedBusiness))} required />
      )}
      <PhoneNumberInput
        handleRef={testData.phoneField}
        onCountryChange={(country) => {
          testData.onCountryChange(country);
          onCountryChange?.(country);
        }}
        value={phoneValue}
        defaultCountry={defaultCountry}
        geoCountry={geoCountry}
        disabled={disabled}
        autoFocus
        // The dial-code countries the workflow offers; absent = all.
        countries={config.phoneVerification?.countries}
        onChange={onPhoneChange}
      />
      {/* No height while empty: the line reads exactly as before. */}
      <View accessibilityLiveRegion="assertive">{filled && error ? (
        liveError ? <ContactWaitWords heard={error}><ErrorLine text={liveError} /></ContactWaitWords> : <ErrorLine text={error} />
      ) : null}</View>
    </View>
  );
}

function ErrorLine({ text }: { text: string }): React.ReactElement {
  const { colors } = useTheme();
  return (
    <UiText variant="bodySmall" color={colors.error} style={{ marginTop: spacing.xs }}>
      {text}
    </UiText>
  );
}
