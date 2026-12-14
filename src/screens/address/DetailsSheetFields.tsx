import React from 'react';
import { View } from 'react-native';

import { radius, spacing } from '../../config/theme';
import { useTheme } from '../../components/runtime';
import { CountryFlag } from '../../components/CountryFlag';
import { UiText } from '../../components/Typography';
import { UiInput } from '../../components/UiInput';
import { FieldLabel } from '../../components/UiField';
import type { AddressFieldMode } from '../../lib/address-field-modes';
import { regionCountryName } from '../../config/regions';
import { useText } from '../../i18n/useText';
import { useFlowLanguage } from '../../i18n/useFlowLanguage';

// The edit-details form primitives (200-line split from DetailsSheet).
// Mirrors the web SDK's DetailsSheetFields; keep the two in lockstep.

/** undefined = never touched (the map's prefill shows); '' = cleared. The
 *  distinction is what lets an applicant DELETE a wrong prefill without the
 *  field refilling itself under their cursor. */
export interface DetailValues {
  propertyNumber: string;
  street?: string;
  unit?: string;
  propertyName: string;
  directions: string;
  neighbourhood?: string;
  city?: string;
  state?: string;
  postcode?: string;
}

export type DetailPatch = Partial<DetailValues>;

export function EditField({
  label,
  value,
  placeholder,
  maxLength,
  disabled,
  multiline,
  required,
  onChange,
}: {
  label: string;
  value: string;
  placeholder?: string;
  maxLength: number;
  disabled?: boolean;
  multiline?: boolean;
  /** Workflow-required (addressCollection.fields): a plain label, and the
   *  pin step's Continue holds until it is filled. Every other field carries
   *  the "Optional" pill (the SDK's label convention, never an asterisk). */
  required?: boolean;
  onChange: (value: string) => void;
}): React.ReactElement {
  const t = useText();
  return (
    <UiInput
      value={value}
      onChangeText={onChange}
      label={label}
      required={required}
      optional={required ? null : t('business.optional')}
      placeholder={placeholder}
      maxLength={maxLength}
      multiline={multiline}
      editable={!disabled}
    />
  );
}

export function SectionHeading({ children }: { children: React.ReactNode }): React.ReactElement {
  const { colors } = useTheme();
  return (
    <UiText
      variant="bodySmall"
      color={colors.textSecondary}
      // Sentence case, as the chip intro's labels (2026-12-02).
      style={{ fontWeight: '600', fontSize: 13, marginBottom: spacing.sm }}
    >
      {children}
    </UiText>
  );
}

/** Read-only country row: the flow's country is a fact of the verification,
 *  not an address field — visually distinct from a disabled input. */
export function CountryRow({ country }: { country: string | null }): React.ReactElement | null {
  const { colors } = useTheme();
  const t = useText();
  const { code: language } = useFlowLanguage();
  if (!country) return null;
  // In the flow's language; the ISO code stands in for an unknown country.
  const name = regionCountryName(country, language);
  return (
    <View>
      {/* The SAME label row UiInput gives its own fields (web: one
          `text-sm font-medium` for both, 10 to the box), so the tile's box
          lines up with the input beside it and the two labels read as one row.
          A fact of the verification, not a field: no pill. */}
      <FieldLabel label={t('address.details.country')} />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.xs + 2,
          height: 48,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: radius.md,
          backgroundColor: colors.backgroundSecondary,
          paddingHorizontal: spacing.sm + 4,
        }}
      >
        <CountryFlag country={country} size={20} />
        <UiText variant="bodyMedium" style={{ fontWeight: '600', flexShrink: 1 }} numberOfLines={1}>
          {name}
        </UiText>
      </View>
      <UiText variant="bodySmall" color={colors.textSecondary} style={{ marginTop: 4 }}>
        {t('address.details.country.hint')}
      </UiText>
    </View>
  );
}

// TOP-aligned, so the two columns' labels and boxes sit on one line. Bottom
// alignment pushed the country tile up by the height of its own caption, since
// it is the taller of the pair (web has no such problem: its grid stretches).
const twoCol = { flexDirection: 'row' as const, gap: spacing.sm, alignItems: 'flex-start' as const };
const col = { flex: 1, minWidth: 0 };

/** The "Area and region" section. Each field honours its workflow mode:
 *  'off' hides it, 'required' marks it. Returns null when all four are off. */
export function AreaFields({
  modes,
  values,
  parts,
  shown,
  country,
  disabled,
  onChange,
}: {
  modes: Record<'neighbourhood' | 'city' | 'state' | 'postcode', AddressFieldMode>;
  values: DetailValues;
  parts: { area?: string | null; city?: string | null; state?: string | null; postcode?: string | null } | null;
  /** Typed wins (a cleared field stays cleared); the map's answer fills the gap. */
  shown: (typed: string | undefined, part: string | null | undefined) => string;
  country: string | null;
  disabled?: boolean;
  onChange: (patch: DetailPatch) => void;
}): React.ReactElement | null {
  const t = useText();
  const on = (k: keyof typeof modes) => modes[k] !== 'off';
  const req = (k: keyof typeof modes) => modes[k] === 'required';
  if (!on('neighbourhood') && !on('city') && !on('state') && !on('postcode')) return null;
  return (
    <View style={{ marginTop: spacing.md }}>
      <SectionHeading>{t('address.details.areaSection')}</SectionHeading>
      {on('neighbourhood') ? (
        <EditField label={t('address.details.neighbourhood')} value={shown(values.neighbourhood, parts?.area)} placeholder={t('address.details.neighbourhood.placeholder')} maxLength={80} disabled={disabled} required={req('neighbourhood')} onChange={(neighbourhood) => onChange({ neighbourhood })} />
      ) : null}
      {on('city') || on('state') ? (
        <View style={[twoCol, { marginTop: spacing.sm }]}>
          {on('city') ? (
            <View style={col}>
              <EditField label={t('address.details.city')} value={shown(values.city, parts?.city)} placeholder={t('address.details.city.placeholder')} maxLength={80} disabled={disabled} required={req('city')} onChange={(city) => onChange({ city })} />
            </View>
          ) : null}
          {on('state') ? (
            <View style={col}>
              <EditField label={t('address.details.state')} value={shown(values.state, parts?.state)} placeholder={t('address.details.state.placeholder')} maxLength={80} disabled={disabled} required={req('state')} onChange={(state) => onChange({ state })} />
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={[twoCol, { marginTop: spacing.sm }]}>
        {on('postcode') ? (
          <View style={col}>
            <EditField label={t('address.details.postcode')} value={shown(values.postcode, parts?.postcode)} placeholder={t('address.details.postcode.placeholder')} maxLength={12} disabled={disabled} required={req('postcode')} onChange={(postcode) => onChange({ postcode })} />
          </View>
        ) : null}
        <View style={col}>
          <CountryRow country={country} />
        </View>
      </View>
    </View>
  );
}
