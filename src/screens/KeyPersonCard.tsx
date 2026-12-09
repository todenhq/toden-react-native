import React from 'react';
import { Pressable, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme, useVerificationConfig } from '../components/runtime';
import { UiText } from '../components/Typography';
import { Icon } from '../components/Icon';
import { CountryFlag } from '../components/CountryFlag';
import {
  rowNeedsEmail,
  initialsOf,
  keyPersonRoleLabel,
  isKeyPersonRowValid,
  type KeyPersonEntry,
} from '../config/keyPeople';
import { keyPeopleRequireOwnership, rowMissingStake } from '../config/keyPersonStake';
import { regionCountryName } from '../config/regions';
import { useText } from '../i18n/useText';
import { useFlowLanguage } from '../i18n/useFlowLanguage';
import type { KeyPersonRole } from '../types/business';

// ---------------------------------------------------------------------------
// One saved key person, summarised — monogram avatar with their ID-issuing
// country flag badged on its corner, name, role · ownership meta, and the
// email their invite will go to. The whole card opens the edit sheet (the
// chevron is the affordance); removal lives INSIDE that sheet, so a stray tap
// can never delete a person.
//
// Same visual language as the applicant step's "this is me" cards, so the two
// screens read as one system.
// ---------------------------------------------------------------------------

export function KeyPersonCard({
  entry,
  emailRequiredFor,
  onPress,
  roleLabel,
  onRemove,
}: {
  entry: KeyPersonEntry;
  emailRequiredFor?: ReadonlySet<KeyPersonRole>;
  onPress: () => void;
  /** Names the hat the HOSTING section is about (sectioned step). */
  roleLabel?: string;
  /** The sectioned step's X: take this person out of that section. */
  onRemove?: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const { code: language } = useFlowLanguage();
  const name = entry.name.trim() || t('keyPeople.card.unnamedPerson');
  const country = entry.country.trim() ? entry.country.trim().toUpperCase() : null;
  const pct = entry.ownershipPct.trim();
  // A row persisted by the old inline UI (or interrupted mid-edit) may be
  // incomplete — the card says so instead of silently blocking Continue. A
  // missing REQUIRED email gets named specifically: "incomplete" on a row
  // whose name, role and country are all filled reads as a bug.
  const required = emailRequiredFor ?? new Set<KeyPersonRole>();
  const stakeRequired = keyPeopleRequireOwnership(useVerificationConfig().business);
  const incomplete = !isKeyPersonRowValid(entry, required, stakeRequired);
  const named = entry.name.trim().length >= 2;
  const problem =
    named && rowMissingStake(entry, stakeRequired)
      ? t('keyPeople.card.ownershipRequired')
      : rowNeedsEmail(entry, required) && entry.email.trim() === '' && named
        ? t('keyPeople.card.emailRequired')
        : t('keyPeople.card.incomplete');

  const meta = [
    roleLabel ?? keyPersonRoleLabel(entry.role, t),
    entry.title.trim() || null,
    pct ? t('keyPeople.card.ownership', { pct }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  // The flag alone doesn't say WHICH country — spell it out, alongside the
  // email their invite goes to.
  const detail = [country ? regionCountryName(country, language) : null, entry.email.trim() || null]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('keyPeople.card.edit', { name })}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: incomplete ? colors.error : colors.border,
        borderRadius: radius.sm,
        backgroundColor: pressed ? colors.backgroundSecondary : colors.background,
        padding: spacing.md - 2,
        marginBottom: spacing.sm,
      })}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: colors.primary100,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <UiText variant="bodySmall" color={colors.primary} style={{ fontWeight: '700' }}>
          {initialsOf(name)}
        </UiText>
        {country ? (
          <View
            style={{
              position: 'absolute',
              bottom: -2,
              end: -4,
              borderRadius: 10,
              borderWidth: 2,
              borderColor: colors.background,
              overflow: 'hidden',
            }}
          >
            <CountryFlag country={country} size={16} />
          </View>
        ) : null}
      </View>

      <View style={{ flex: 1, minWidth: 0, marginStart: spacing.sm + 4 }}>
        <UiText variant="bodyMedium" numberOfLines={1} style={{ fontWeight: '600' }}>
          {name}
        </UiText>
        <UiText variant="bodySmall" color={colors.textMuted} numberOfLines={1} style={{ marginTop: 1 }}>
          {meta}
        </UiText>
        {incomplete ? (
          <UiText variant="bodySmall" color={colors.error} numberOfLines={1} style={{ marginTop: 1 }}>
            {problem}
          </UiText>
        ) : detail !== '' ? (
          <UiText variant="bodySmall" color={colors.textMuted} numberOfLines={1} style={{ marginTop: 1 }}>
            {detail}
          </UiText>
        ) : null}
        {entry.documentRemoved ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
            <Icon name="file-text" size={14} color={colors.warning} />
            <UiText variant="bodySmall" color={colors.textDark} numberOfLines={1} style={{ flex: 1, fontWeight: '500' }}>
              {t('keyPeople.card.documentRemoved')}
            </UiText>
          </View>
        ) : null}
      </View>

      <Icon name="pencil" size={16} color={colors.textMuted} />
      {onRemove ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('keyPeople.card.removeFromSection', { name })}
          hitSlop={8}
          onPress={onRemove}
          style={{ marginStart: 4, padding: 4 }}
        >
          <Icon name="close" size={16} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}
