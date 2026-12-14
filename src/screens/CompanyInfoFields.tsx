import React from 'react';
import { View } from 'react-native';

import { spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { useText } from '../i18n/useText';
import { CompanyInfoInput, type CompanyInfoDef } from './CompanyInfoInput';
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
// the finding. Field list, labels, placeholders and controls mirror the
// web SDK's BusinessCompanyInfoFields 1:1; one field is CompanyInfoInput.
// ---------------------------------------------------------------------------

// Labels and placeholders are text keys (the web SDK's business.companyInfo.*).
// The phone field shows the dial-code control's own placeholder, so it has none.
// The autofill hints let the keyboard offer what it knows about the company
// (web autoComplete). No field carries a decorative icon (2026-12-11).
const FIELD_DEFS: CompanyInfoDef[] = [
  {
    key: 'address',
    label: 'business.companyInfo.address.label',
    placeholder: 'business.companyInfo.address.placeholder',
    autoComplete: 'street-address',
    textContentType: 'fullStreetAddress',
  },
  {
    key: 'email',
    label: 'business.companyInfo.email.label',
    placeholder: 'business.companyInfo.email.placeholder',
    kind: 'email',
    autoComplete: 'email',
    textContentType: 'emailAddress',
  },
  { key: 'phone', label: 'business.companyInfo.phone.label', placeholder: null, kind: 'phone' },
  {
    key: 'website',
    label: 'business.companyInfo.website.label',
    placeholder: 'business.companyInfo.website.placeholder',
    kind: 'website',
    autoComplete: 'url',
    textContentType: 'URL',
  },
  {
    key: 'dateOfIncorporation',
    label: 'business.companyInfo.dateOfIncorporation.label',
    placeholder: 'business.companyInfo.dateOfIncorporation.placeholder',
    kind: 'date',
  },
  {
    key: 'taxId',
    label: 'business.companyInfo.taxId.label',
    placeholder: 'business.companyInfo.taxId.placeholder',
    autoComplete: 'off',
    textContentType: 'none',
  },
  {
    key: 'vatNumber',
    label: 'business.companyInfo.vatNumber.label',
    placeholder: 'business.companyInfo.vatNumber.placeholder',
    autoComplete: 'off',
    textContentType: 'none',
  },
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
  showRegisterNote = true,
  onChange,
}: {
  values: BusinessState;
  modes: Record<CompanyInfoField, CompanyInfoMode>;
  /** Seeds the phone dial code: the company's country of registration. */
  country?: string;
  /** The visitor's IP country: the dial-code seed of last resort, and the
   *  row pinned to the top of the picker. */
  geoCountry?: string | null;
  /** Whether to say the details are checked against the register's record:
   *  not when nothing came from a register (registerRecordNoteShown). */
  showRegisterNote?: boolean;
  onChange: (field: CompanyInfoField, value: string) => void;
}): React.ReactElement | null {
  const { colors } = useTheme();
  const t = useText();
  const visible = FIELD_DEFS.filter((f) => modes[f.key] !== 'off');
  if (visible.length === 0) return null;

  return (
    <View>
      <UiText variant="label" accessibilityRole="header">
        {t('business.companyInfo.title')}
      </UiText>
      {showRegisterNote ? (
        <UiText variant="bodySmall" color={colors.textSecondary} style={{ marginTop: 2 }}>
          {t('business.companyInfo.description')}
        </UiText>
      ) : null}
      {visible.map((f) => (
        <View key={f.key} style={{ marginTop: spacing.md }}>
          <CompanyInfoInput
            def={f}
            required={modes[f.key] === 'required'}
            value={values[f.key]}
            country={country}
            geoCountry={geoCountry}
            onChange={onChange}
          />
        </View>
      ))}
    </View>
  );
}
