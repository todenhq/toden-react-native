import React from 'react';
import { View } from 'react-native';

import { UiAlert } from '../components/UiAlert';
import { UiField } from '../components/UiField';
import { FieldTextInput } from '../components/FieldTextInput';
import { BusinessRegionField, type BusinessRegion } from './BusinessRegionField';
import { BusinessNumberInputs } from './BusinessNumberInputs';
import { spacing } from '../config/theme';
import { CompanyInfoFields } from './CompanyInfoFields';
import { isValidContactEmail } from '../config/contact';
import { useText } from '../i18n/useText';
import type { BusinessState } from '../store/state';
import type { BusinessProductDef } from '../config/business';
import type { RegistrationHint } from '../config/registrationHint';
import type { CompanyInfoField, CompanyInfoMode } from '../types/business';

// ---------------------------------------------------------------------------
// The DETAILS screen of the business step: confirming what the register said.
//
// Registration number and name stay editable here: the register has answered
// by now, and this is where its answer is confirmed or corrected. Split from
// BusinessDetailsStep (200-line rule); field order mirrors the web SDK.
// ---------------------------------------------------------------------------

export function BusinessDetailsFields({
  business,
  productDef,
  regHint,
  numberValid,
  formatOk,
  requireName,
  country,
  geoCountry,
  modes,
  showCompanyInfo,
  showContactEmail,
  showRegisterNote,
  notice,
  regions,
  onChange,
}: {
  business: BusinessState;
  productDef: BusinessProductDef;
  regHint: RegistrationHint;
  numberValid: boolean;
  formatOk: boolean;
  requireName: boolean;
  country: string;
  geoCountry?: string | null;
  modes: Record<CompanyInfoField, CompanyInfoMode>;
  showCompanyInfo: boolean;
  showContactEmail: boolean;
  /** Whether the company information says it is checked against the
   *  register's record (config/businessRegisterGap.ts registerRecordNoteShown). */
  showRegisterNote: boolean;
  /** Why search by name is not on offer (the server's words), or null. */
  notice?: string | null;
  /** Registry regions, when number entry has to ask for one. */
  regions?: BusinessRegion[];
  onChange: <K extends keyof BusinessState>(key: K, value: BusinessState[K]) => void;
}): React.ReactElement {
  const regNumber = business.registrationNumber;
  const contactEmail = business.contactEmail;
  return (
    <View>
      {notice ? (
        <View style={{ marginBottom: spacing.md }}>
          <UiAlert variant="info" message={notice} />
        </View>
      ) : null}
      <BusinessRegionField regions={regions ?? []} region={business.subdivisionCode} />
      <BusinessNumberInputs
        productDef={productDef}
        regHint={regHint}
        number={regNumber}
        numberValid={numberValid}
        formatOk={formatOk}
        name={business.registrationName}
        showName
        requireName={requireName}
        onNumber={(text) => onChange('registrationNumber', text)}
        onName={(text) => onChange('registrationName', text)}
      />

      {showCompanyInfo ? (
        <>
          <View style={{ height: spacing.md }} />
          <CompanyInfoFields
            values={business}
            modes={modes}
            country={country}
            geoCountry={geoCountry}
            showRegisterNote={showRegisterNote}
            onChange={(field, value) => onChange(field, value)}
          />
        </>
      ) : null}

      {showContactEmail ? (
        <>
          <View style={{ height: spacing.md }} />
          <BusinessContactEmailField value={contactEmail} onChange={(text) => onChange('contactEmail', text)} />
        </>
      ) : null}
    </View>
  );
}

/**
 * The optional contact email for key-people verification invites, shown when
 * the workflow emails full-KYC invite links. Its own component so it keeps its
 * own blur state. Mirrors the web SDK's BusinessContactEmailField.
 */
function BusinessContactEmailField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}): React.ReactElement {
  const t = useText();
  const invalid = value.trim() !== '' && !isValidContactEmail(value.trim());
  return (
    <UiField
      label={t('business.contactEmail.label')}
      optional={t('business.optional')}
      hint={t('business.contactEmail.hint')}
      error={invalid ? t('business.error.invalidEmail') : null}
      prefilled={value !== ''}
    >
      <FieldTextInput
        value={value}
        onChangeText={onChange}
        placeholder={t('business.contactEmail.placeholder')}
        keyboardType="email-address"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
      />
    </UiField>
  );
}
