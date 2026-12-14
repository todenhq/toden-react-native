import React, { useState } from 'react';
import { View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useFlowState, useVerificationConfig, useVerificationStore, useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { UiButton } from '../components/UiButton';
import { useText } from '../i18n/useText';
import { UiInput } from '../components/UiInput';
import { FieldLabel } from '../components/UiField';
import { UiSelect } from '../components/UiSelect';
import { Pressable } from 'react-native';
import { Icon } from '../components/Icon';
import { CountryFlag } from '../components/CountryFlag';
import {
  KEY_PERSON_ROLES,
  initialsOf,
  keyPersonRoleLabel,
  isKeyPersonRowValid,
  namesLooselyMatch,
} from '../config/keyPeople';
import type { ApplicantRole } from '../types/business';

// ---------------------------------------------------------------------------
// The applicant declares who they are to the business, then verifies their own
// identity in the ordinary individual capture steps that follow.
//
// When key people were entered earlier, the applicant may BE one of them — so
// the step first asks "which of these is you?" (pre-selected when the
// consumer's userData name matches). Picking themselves flags that entry on
// the submission and the server merges the two records: one person, one KYC,
// one screening, no duplicate invite. "I'm not one of these" falls through to
// the plain role + name form. Mirrors the web SDK's ApplicantRoleStep.
// ---------------------------------------------------------------------------

const APPLICANT_ROLES: ApplicantRole[] = [...KEY_PERSON_ROLES, 'authorized_representative'];

export function ApplicantRoleStep(): React.ReactElement {
  const store = useVerificationStore();
  const config = useVerificationConfig();
  const { colors } = useTheme();
  const t = useText();
  const stored = useFlowState((s) => s.businessApplication);

  // The valid entered PEOPLE, keeping their ORIGINAL index — the payload flag
  // is index-based, so the list and the submission can never disagree. A
  // corporate shareholder is excluded: "which of these is you?" is a question
  // about humans, and a company can never be the person filling in the form.
  const people = stored.keyPeople
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => !row.isCorporate && isKeyPersonRowValid(row));
  const hasPeople = people.length > 0;

  const propName = [config.userData?.firstName, config.userData?.lastName]
    .filter(Boolean)
    .join(' ');

  // Tri-state: a person's index, 'other', or nothing chosen yet. First arrival
  // pre-selects the applicant's own entry when the userData name matches
  // (they still confirm) — and when the name matches NOBODY listed, "I'm not
  // one of these people" is what that fact means, so it is pre-selected
  // instead (mirrors the web SDK). A stored choice always wins.
  const [selection, setSelection] = useState<number | 'other' | null>(() => {
    if (stored.applicantKeyPersonIndex !== null) return stored.applicantKeyPersonIndex;
    if (stored.applicantRole) return 'other';
    if (propName) {
      const match = people.find(({ row }) => namesLooselyMatch(propName, row.name));
      return match ? match.index : people.length > 0 ? 'other' : null;
    }
    return null;
  });
  const [role, setRole] = useState<ApplicantRole | null>(stored.applicantRole);
  // Pre-filled from the consumer's userData when nothing was typed yet — the
  // applicant is usually the person the integrator already knows about.
  const [name, setName] = useState(() => stored.applicantName || propName);

  const handleContinue = (): void => {
    if (typeof selection === 'number') {
      const person = stored.keyPeople[selection];
      if (!person) return;
      store.getState().setApplicant(person.role, person.name.trim(), selection);
      // Their entry already answered "where was your ID issued?" — the leg
      // uses that country and the country-select step is skipped (see
      // derive.hasCountrySelect).
      if (person.country.trim() !== '') {
        store.getState().setCountry(person.country.trim().toUpperCase());
      }
    } else {
      if (!role) return;
      store.getState().setApplicant(role, name, null);
    }
    store.getState().nextStep();
  };

  const canContinue = hasPeople
    ? typeof selection === 'number' || (selection === 'other' && role !== null)
    : role !== null;

  return (
    <View>
      {/* Regulatory note card — the web SDK's ScanFace callout (rounded-xl,
          p-4, 36px icon tile). */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.backgroundSecondary,
          borderRadius: radius.sm,
          padding: spacing.md,
        }}
      >
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: radius.xs,
            backgroundColor: colors.primary100,
            alignItems: 'center',
            justifyContent: 'center',
            marginEnd: spacing.sm + 4,
          }}
        >
          <Icon name="scan-face" size={18} color={colors.primary} />
        </View>
        <UiText variant="bodySmall" style={{ flex: 1 }}>
          {t('business.applicant.notice')}
        </UiText>
      </View>

      {hasPeople ? (
        <>
          <View style={{ height: spacing.lg }} />
          <UiText variant="bodySmall" style={{ fontWeight: '600', marginBottom: spacing.sm }}>
            {t('business.applicant.whoLabel')}
          </UiText>
          {people.map(({ row, index }) => (
            <SelfCard
              key={index}
              name={row.name.trim()}
              subtitle={keyPersonRoleLabel(row.role, t) ?? undefined}
              ownershipPct={row.ownershipPct.trim() || null}
              country={row.country.trim() ? row.country.trim().toUpperCase() : null}
              selected={selection === index}
              onPress={() => setSelection(index)}
            />
          ))}
          <SelfCard
            name={t('business.applicant.notListed')}
            other
            selected={selection === 'other'}
            onPress={() => setSelection('other')}
          />
          {typeof selection === 'number' ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                backgroundColor: colors.primary100,
                borderRadius: radius.xs,
                paddingHorizontal: spacing.sm + 4,
                paddingVertical: spacing.sm + 2,
                marginTop: spacing.xs,
              }}
            >
              <Icon name="check" size={14} color={colors.primary} />
              <UiText variant="bodySmall" style={{ flex: 1, marginStart: spacing.xs + 2 }}>
                {t('business.applicant.selfNote')}
              </UiText>
            </View>
          ) : null}
        </>
      ) : null}

      {!hasPeople || selection === 'other' ? (
        <>
          <View style={{ height: spacing.lg }} />
          {/* The label convention: required plain (spoken "Required"), optional
              with the "Optional" pill, 10 to the field; never an asterisk. */}
          <FieldLabel
            label={t('business.applicant.roleLabel')}
            required
            variant="bodySmall"
            textStyle={{ fontWeight: '600' }}
          />
          <UiSelect
            value={role}
            hint={t('business.applicant.rolePlaceholder')}
            sheetTitle={t('business.applicant.roleSheetTitle')}
            options={APPLICANT_ROLES.map((option) => ({
              value: option,
              label: keyPersonRoleLabel(option, t) ?? option,
            }))}
            onChange={setRole}
          />

          <View style={{ height: spacing.md }} />
          <UiInput
            label={t('business.applicant.nameLabel')}
            optional={t('business.optional')}
            value={name}
            onChangeText={setName}
            placeholder={t('business.applicant.namePlaceholder')}
            autoCapitalize="words"
          />
        </>
      ) : null}

      <View style={{ height: spacing.xl }} />
      <UiButton label={t('common.continue')} onPress={handleContinue} disabled={!canContinue} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// One selectable "this is me" card — monogram avatar with the person's
// ID-issuing-country flag badged on its corner, name + role/ownership, and a
// radio dot. The "someone else" variant swaps the avatar for an add-person
// icon on a dashed border. Mirrors the web SDK's ApplicantRoleStep cards 1:1.
// ---------------------------------------------------------------------------

function SelfCard({
  name,
  subtitle,
  ownershipPct,
  country,
  other = false,
  selected,
  onPress,
}: {
  name: string;
  subtitle?: string;
  ownershipPct?: string | null;
  country?: string | null;
  /** The dashed "I'm not one of these people" variant. */
  other?: boolean;
  selected: boolean;
  onPress: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={name}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: selected ? 1.5 : 1,
        borderStyle: other && !selected ? 'dashed' : 'solid',
        borderColor: selected ? colors.primary : colors.border,
        borderRadius: radius.sm,
        backgroundColor: selected ? colors.primary50 : colors.background,
        padding: spacing.md - 2,
        marginBottom: spacing.sm,
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: other && !selected ? colors.backgroundSecondary : colors.primary100,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {other ? (
          <Icon name="user-plus" size={18} color={selected ? colors.primary : colors.textMuted} />
        ) : (
          <UiText variant="bodySmall" color={colors.primary} style={{ fontWeight: '700' }}>
            {initialsOf(name)}
          </UiText>
        )}
        {country ? (
          <View
            style={{
              position: 'absolute',
              bottom: -2,
              end: -4,
              borderRadius: 10,
              borderWidth: 2,
              borderColor: selected ? colors.primary50 : colors.background,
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
        {subtitle ? (
          <UiText variant="bodySmall" color={colors.textMuted} numberOfLines={1} style={{ marginTop: 1 }}>
            {subtitle}
            {ownershipPct ? ` · ${t('business.applicant.ownership', { pct: ownershipPct })}` : ''}
          </UiText>
        ) : null}
      </View>

      {/* Radio dot — filled with a check when selected. */}
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 10,
          borderWidth: 2,
          borderColor: selected ? colors.primary : colors.border,
          backgroundColor: selected ? colors.primary : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
          marginStart: spacing.sm,
        }}
      >
        {selected ? <Icon name="check" size={12} color={colors.background} /> : null}
      </View>
    </Pressable>
  );
}
