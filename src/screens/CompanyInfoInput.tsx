import React from 'react';
import type { TextInputProps } from 'react-native';

import { UiField } from '../components/UiField';
import { FieldTextInput } from '../components/FieldTextInput';
import { UiDateField } from '../components/UiDateField';
import { PhoneNumberInput } from '../components/PhoneNumberInput';
import { CompanyTypeField } from './CompanyTypeField';
import { isValidContactEmail } from '../config/contact';
import { isValidWebsite } from '../config/website';
import { isFutureIsoDate, todayIsoDate } from '../lib/calendar';
import { useText } from '../i18n/useText';
import type { CompanyInfoField } from '../types/business';

// ---------------------------------------------------------------------------
// One company field on the business details step: its own component so each
// keeps its own blur state (the error waits until the person leaves the box).
// Split from CompanyInfoFields (200-line rule); mirrors the web SDK's
// CompanyInfoInput in BusinessCompanyInfoFields.
// ---------------------------------------------------------------------------

export interface CompanyInfoDef {
  key: CompanyInfoField;
  label: string;
  placeholder: string | null;
  kind?: 'phone' | 'date' | 'email' | 'website';
  autoComplete?: TextInputProps['autoComplete'];
  textContentType?: TextInputProps['textContentType'];
}

export function CompanyInfoInput({
  def: f,
  required,
  value,
  country,
  geoCountry,
  onChange,
}: {
  def: CompanyInfoDef;
  required: boolean;
  value: string;
  country?: string;
  geoCountry?: string | null;
  onChange: (field: CompanyInfoField, value: string) => void;
}): React.ReactElement {
  const t = useText();
  const label = t(f.label);
  const placeholder = f.placeholder ? t(f.placeholder) : undefined;
  // Emptiness holds Continue rather than showing an error; a malformed email
  // or website shows one once the person leaves the box.
  const error =
    value === ''
      ? null
      : f.kind === 'email' && !isValidContactEmail(value)
        ? t('business.error.invalidEmail')
        : f.kind === 'website' && !isValidWebsite(value)
          ? t('business.error.invalidWebsite')
          : null;

  return (
    <UiField
      label={label}
      // A required field has a plain label, an optional one the pill.
      optional={required ? null : t('business.optional')}
      error={error}
      prefilled={value !== ''}
      // No company is incorporated after today: a later date already held (a
      // resumed session) shows in the error colour and holds Continue.
      invalid={f.kind === 'date' && isFutureIsoDate(value)}
    >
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
        // A date gets the picker, not a text box: the same control the
        // questionnaire uses; emits strict YYYY-MM-DD. Later days than
        // today cannot be picked.
        <UiDateField
          value={value || undefined}
          placeholder={placeholder}
          title={label}
          maxDate={todayIsoDate()}
          invalid={isFutureIsoDate(value)}
          onChange={(iso) => onChange(f.key, iso)}
        />
      ) : f.key === 'companyType' ? (
        // The register country's own types when it has some (CompanyTypeField).
        <CompanyTypeField
          country={country ?? ''}
          value={value}
          placeholder={placeholder}
          onChange={(text) => onChange('companyType', text)}
        />
      ) : (
        <FieldTextInput
          value={value}
          onChangeText={(text) => onChange(f.key, text)}
          placeholder={placeholder}
          keyboardType={f.kind === 'email' ? 'email-address' : f.kind === 'website' ? 'url' : 'default'}
          autoCapitalize={f.kind === 'email' || f.kind === 'website' ? 'none' : 'words'}
          autoCorrect={f.kind !== 'email' && f.kind !== 'website'}
          autoComplete={f.autoComplete}
          textContentType={f.textContentType}
        />
      )}
    </UiField>
  );
}
