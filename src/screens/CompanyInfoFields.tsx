import React from 'react';
import { View } from 'react-native';

import { spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { useText } from '../i18n/useText';
import { UiInput } from '../components/UiInput';
import { UiDateField } from '../components/UiDateField';
import { PhoneNumberInput } from '../components/PhoneNumberInput';
import { isValidContactEmail } from '../config/contact';
import { isValidWebsite } from '../config/website';
import type { CompanyInfoField, CompanyInfoMode } from '../types/business';
import type { BusinessState } from '../store/state';

// ---------------------------------------------------------------------------
// The company profile a KYB workflow asks for.
//
// Split from BusinessDetailsStep (200-line rule). Each field's mode comes from
// the workflow and must match the server's resolution exactly — a field marked
// optional here but required there produces a 422 the user cannot act on. The
// last five are registry facts the applicant STATES: asked as their own answer
// rather than filled from the register, because where the two differ that is
// the finding. Field list, labels, placeholders and controls mirror the web
// SDK's BusinessCompanyInfoFields 1:1.
// ---------------------------------------------------------------------------

// Labels and placeholders are text keys (the web SDK's business.companyInfo.*).
// The phone field shows the dial-code control's own placeholder, so it has none.
const FIELD_DEFS: Array<{
  key: CompanyInfoField;
  label: string;
  placeholder: string | null;
  kind?: 'phone' | 'date' | 'email' | 'website';
}> = [
  { key: 'address', label: 'business.companyInfo.address.label', placeholder: 'business.companyInfo.address.placeholder' },
  { key: 'email', label: 'business.companyInfo.email.label', placeholder: 'business.companyInfo.email.placeholder', kind: 'email' },
  { key: 'phone', label: 'business.companyInfo.phone.label', placeholder: null, kind: 'phone' },
  { key: 'website', label: 'business.companyInfo.website.label', placeholder: 'business.companyInfo.website.placeholder', kind: 'website' },
  {
    key: 'dateOfIncorporation',
    label: 'business.companyInfo.dateOfIncorporation.label',
    placeholder: 'business.companyInfo.dateOfIncorporation.placeholder',
    kind: 'date',
  },
  { key: 'taxId', label: 'business.companyInfo.taxId.label', placeholder: 'business.companyInfo.taxId.placeholder' },
  { key: 'vatNumber', label: 'business.companyInfo.vatNumber.label', placeholder: 'business.companyInfo.vatNumber.placeholder' },
  {
    key: 'companyType',
    label: 'business.companyInfo.companyType.label',
    placeholder: 'business.companyInfo.companyType.placeholder',
  },
  {
    key: 'natureOfBusiness',
    label: 'business.companyInfo.natureOfBusiness.label',
    placeholder: 'business.companyInfo.natureOfBusiness.placeholder',
  },
];

export function CompanyInfoFields({
  values,
  modes,
  country,
  geoCountry,
  onChange,
}: {
  values: BusinessState;
  modes: Record<CompanyInfoField, CompanyInfoMode>;
  /** Seeds the phone dial code: the company's country of registration. */
  country?: string;
  /** The visitor's IP country: the dial-code seed of last resort, and the
   *  row pinned to the top of the picker. */
  geoCountry?: string | null;
  onChange: (field: CompanyInfoField, value: string) => void;
}): React.ReactElement | null {
  const { colors } = useTheme();
  const t = useText();
  const visible = FIELD_DEFS.filter((f) => modes[f.key] !== 'off');
  if (visible.length === 0) return null;

  return (
    <View>
      <UiText variant="label">{t('business.companyInfo.title')}</UiText>
      <UiText variant="bodySmall" color={colors.textSecondary} style={{ marginTop: 2 }}>
        {t('business.companyInfo.description')}
      </UiText>
      {visible.map((f) => {
        const required = modes[f.key] === 'required';
        const value = values[f.key];
        const label = t(required ? 'business.labelRequired' : 'business.labelOptional', { label: t(f.label) });
        const placeholder = f.placeholder ? t(f.placeholder) : undefined;
        const error =
          f.kind === 'email' && value !== '' && !isValidContactEmail(value)
            ? t('business.error.invalidEmail')
            : f.kind === 'website' && value !== '' && !isValidWebsite(value)
              ? t('business.error.invalidWebsite')
              : null;
        return (
          <View key={f.key} style={{ marginTop: spacing.md }}>
            {f.kind === 'phone' || f.kind === 'date' ? (
              <UiText variant="label" style={{ marginBottom: spacing.sm }}>
                {label}
              </UiText>
            ) : null}
            {f.kind === 'phone' ? (
              // The same control the phone-verification step uses: dial-code
              // picker, as-you-type national formatting, E.164 out. A business
              // number is a phone number, and a bare text box gets back a dozen
              // different shapes of the same digits. `value` carries the
              // register's number when the lookup returned one.
              <PhoneNumberInput
                value={value}
                defaultCountry={country || geoCountry || undefined}
                geoCountry={geoCountry}
                onChange={({ e164 }) => onChange('phone', e164)}
              />
            ) : f.kind === 'date' ? (
              // A date gets the picker, not a text box — same control the
              // questionnaire uses; emits strict YYYY-MM-DD.
              <UiDateField
                value={value || undefined}
                placeholder={placeholder}
                onChange={(iso) => onChange(f.key, iso)}
              />
            ) : (
              <UiInput
                label={label}
                value={value}
                onChangeText={(text) => onChange(f.key, text)}
                placeholder={placeholder}
                keyboardType={f.kind === 'email' ? 'email-address' : 'default'}
                autoCapitalize={f.kind === 'email' || f.kind === 'website' ? 'none' : 'words'}
                error={error}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}
