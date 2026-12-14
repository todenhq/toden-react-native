import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme, useVerificationConfig } from '../components/runtime';
import { UiText } from '../components/Typography';
import { UiInput } from '../components/UiInput';
import { FieldLabel, OptionalTag } from '../components/UiField';
import { Icon } from '../components/Icon';
import { OwnershipSlider } from '../components/OwnershipSlider';
import { CountryField } from '../components/CountryField';
import type { DialCodeOption } from '../components/DialCodePicker';
import { ALL_REGION_CODES, compareNames, regionCountryName } from '../config/regions';
import { isValidContactEmail } from '../config/contact';
import { rowNeedsEmail, type KeyPersonEntry } from '../config/keyPeople';
import { keyPeopleRequireOwnership, rowNeedsStake } from '../config/keyPersonStake';
import {
  primaryRole,
  rolesOf,
  type KeyPeopleSection as SectionKey,
} from '../config/keyPeopleSections';
import type { KeyPersonRole } from '../types/business';
import { KeyPersonKindToggle } from './KeyPersonKindToggle';
import { KeyPersonOwners } from './KeyPersonOwners';
import { KeyPersonRoleChips } from './KeyPersonRoleChips';
import { useText } from '../i18n/useText';
import { useFlowLanguage } from '../i18n/useFlowLanguage';

// ---------------------------------------------------------------------------
// The key-person FIELDS, scoped by the SECTION that opened the sheet: the
// section already said what this person is, so no coarse role dropdown — the
// UBO form asks name/stake/country/email, the shareholder form adds the
// individual-or-company toggle, and the representative form picks between the
// real classifications (chips) with the human nuance ("CFO, Board Member")
// captured as a free-text title. Mirrors the web SDK's KeyPersonForm 1:1.
// ---------------------------------------------------------------------------

/** Whether the role is an ownership one (% is only meaningful then). */
function isOwnerRole(role: KeyPersonRole): boolean {
  return role === 'beneficial_owner' || role === 'shareholder';
}

/** Every ISO-2 we can name, alphabetical in the flow's language: built once per language, shared by all mounts. */
const countryOptions = new Map<string, DialCodeOption[]>();
function allCountryOptions(language: string): DialCodeOption[] {
  let options = countryOptions.get(language);
  if (!options) {
    options = [...ALL_REGION_CODES]
      .map((code) => ({ code, name: regionCountryName(code, language) }))
      .sort((a, b) => compareNames(a.name, b.name, language));
    countryOptions.set(language, options);
  }
  return options;
}

export function KeyPersonForm({
  entry,
  section,
  corporateKyb = false,
  onChange,
  uboThreshold = 25,
  combinedPctError = null,
  emailRequiredFor,
}: {
  entry: KeyPersonEntry;
  /** The section whose add-tile or card opened the sheet. */
  section: SectionKey;
  /** The workflow sends corporate shareholders their own KYB application -
   *  the callout must tell that truth instead of the screening-only one. */
  corporateKyb?: boolean;
  onChange: (patch: Partial<KeyPersonEntry>) => void;
  /** Roles whose email is mandatory (they are sent a verification link). */
  emailRequiredFor?: ReadonlySet<KeyPersonRole>;
  /** Ownership % at/above which the server treats a person as a beneficial
   *  owner (the workflow's `keyPeople.ownershipThreshold`, default 25). */
  uboThreshold?: number;
  /**
   * Set when this draft's % would push the COMBINED ownership across all
   * people past 100% — shown on the % field as a warning. It never blocks
   * saving (the fix may live on a different person); the list's summary and
   * the disabled Continue enforce the total.
   */
  combinedPctError?: string | null;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const { code: language } = useFlowLanguage();
  const options = useMemo(() => allCountryOptions(language), [language]);

  const nameInvalid = entry.name !== '' && entry.name.trim().length < 2;
  const emailInvalid = entry.email.trim() !== '' && !isValidContactEmail(entry.email.trim());
  const needsEmail = rowNeedsEmail(entry, emailRequiredFor ?? new Set());
  // COLLAPSED by default so the company sheet stays five fields; open when
  // owners already exist (a restored draft, a look-through find). The
  // capability is one tap away, not one field more. Mirrors the web SDK.
  const [showOwners, setShowOwners] = useState((entry.owners?.length ?? 0) > 0);
  const pct = entry.ownershipPct.trim();
  const stakeRequired = keyPeopleRequireOwnership(useVerificationConfig().business) && rowNeedsStake(entry);
  const pctNum = Number(pct);
  const pctInvalid = pct !== '' && (!Number.isFinite(pctNum) || pctNum < 0 || pctNum > 100);
  // Surface the regulatory consequence as feedback: at/above the threshold the
  // server escalates this person to a beneficial owner regardless of the role
  // picked. Quiet when they already chose UBO — nothing new to say.
  const corp = entry.isCorporate;
  const roles = rolesOf(entry);
  const uboHint =
    !corp && !pctInvalid && pct !== '' && pctNum >= uboThreshold && !roles.includes('beneficial_owner');
  const belowThresholdNote =
    section === 'ubos' && !pctInvalid && pct !== '' && pctNum > 0 && pctNum < uboThreshold;

  const setRoles = (next: KeyPersonRole[]): void =>
    onChange({ roles: next, role: primaryRole(next) });

  return (
    <View>
      {/* Only shareholders can be a company: a beneficial owner is a natural
          person in every regime that defines one, and a representative form
          is about the people who act. */}
      {section === 'shareholders' ? (
        <>
          <KeyPersonKindToggle
            isCorporate={corp}
            onChange={(isCorporate) =>
              // Beneficial ownership is a claim about a person, so switching
              // to a company reads the role set down rather than leaving an
              // impossible one.
              onChange({
                isCorporate,
                ...(isCorporate
                  ? {
                      roles: roles.map((r) => (r === 'beneficial_owner' ? 'shareholder' : r)),
                      role: primaryRole(
                        roles.map((r) => (r === 'beneficial_owner' ? 'shareholder' : r)),
                      ),
                    }
                  : { registrationNumber: '', owners: [] }),
              })
            }
          />
          <View style={{ height: spacing.sm }} />
        </>
      ) : null}
      <UiInput
        label={corp ? t('keyPeople.form.name.labelCompany') : t('keyPeople.form.name.labelPerson')}
        value={entry.name}
        onChangeText={(name) => onChange({ name })}
        placeholder={corp ? t('keyPeople.form.name.placeholderCompany') : t('keyPeople.form.name.placeholderPerson')}
        required
        // It's a name — start every word capitalized.
        autoCapitalize="words"
        error={
          nameInvalid
            ? corp
              ? t('keyPeople.form.name.errorCompany')
              : t('keyPeople.form.name.errorPerson')
            : null
        }
      />

      {section === 'representatives' ? (
        <>
          <View style={{ height: spacing.sm }} />
          <KeyPersonRoleChips roles={roles} onRoles={setRoles} />
        </>
      ) : null}

      {!corp ? (
        <>
          <View style={{ height: spacing.sm }} />
          <UiInput
            label={t('keyPeople.form.title.label')}
            optional={t('business.optional')}
            value={entry.title}
            onChangeText={(title) => onChange({ title })}
            placeholder={t('keyPeople.form.title.placeholder')}
            autoCapitalize="words"
            autoCorrect={false}
          />
        </>
      ) : null}

      <View style={{ height: spacing.sm }} />
      <UiInput
        // The label convention (user decision 2026-12-11): plain when required,
        // the "Optional" pill when not; never an asterisk.
        label={t('keyPeople.form.ownership.label')}
        required={stakeRequired}
        optional={stakeRequired ? null : t('business.optional')}
        value={entry.ownershipPct}
        onChangeText={(ownershipPct) => onChange({ ownershipPct })}
        placeholder="0"
        keyboardType="decimal-pad"
        suffix={
          <UiText variant="bodySmall" color={colors.textMuted}>
            %
          </UiText>
        }
        error={pctInvalid ? t('keyPeople.form.ownership.errorRange') : combinedPctError}
        helper={
          uboHint
            ? t('keyPeople.form.ownership.uboHint', { threshold: uboThreshold })
            : belowThresholdNote
              ? t('keyPeople.form.ownership.belowThreshold', { threshold: uboThreshold })
              : stakeRequired && pct === ''
                ? t('keyPeople.form.ownership.required')
                : undefined
        }
      />
      <View style={{ height: spacing.xs }} />
      {/* The slider rests at 0 for an undeclared stake; only a drag writes a
          value, so an untouched slider still submits "not declared". */}
      <OwnershipSlider
        value={pct !== '' && Number.isFinite(Number(pct)) ? Number(pct) : 0}
        onChange={(next) => onChange({ ownershipPct: String(next) })}
      />

      {corp ? (
        <>
          <View style={{ height: spacing.sm }} />
          <UiInput
            label={t('keyPeople.form.registrationNumber.label')}
            optional={t('business.optional')}
            value={entry.registrationNumber}
            onChangeText={(registrationNumber) => onChange({ registrationNumber })}
            placeholder={t('keyPeople.form.registrationNumber.placeholder')}
            autoCapitalize="characters"
          />
        </>
      ) : null}

      <View style={{ height: spacing.sm }} />
      <FieldLabel
        label={t('keyPeople.form.country.label')}
        aside={corp ? t('keyPeople.form.country.hintCompany') : t('keyPeople.form.country.hintPerson')}
        optional={t('business.optional')}
      />
      {/* The SAME sheet as the phone field's dial-code picker (keyboard-aware,
          autofocused search, results pinned above the keys) — minus the dial
          codes. Two country pickers that feel different would read as a bug. */}
      <CountryField
        value={entry.country || null}
        options={options}
        onChange={(country) => onChange({ country })}
      />

      {corp && !showOwners ? (
        <>
          <View style={{ height: spacing.sm }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('keyPeople.form.owners.toggle')}, ${t('business.optional')}`}
            onPress={() => setShowOwners(true)}
            hitSlop={8}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}
          >
            <Icon name="chevron-right" size={16} color={colors.textSecondary} />
            <UiText
              variant="bodyMedium"
              color={colors.textSecondary}
              style={{ fontWeight: '500' }}
            >
              {t('keyPeople.form.owners.toggle')}
            </UiText>
            <OptionalTag text={t('business.optional')} />
          </Pressable>
        </>
      ) : null}
      {corp && showOwners ? (
        <>
          <View style={{ height: spacing.sm }} />
          <KeyPersonOwners
            owners={entry.owners ?? []}
            companyName={entry.name}
            onChange={(owners) => onChange({ owners })}
          />
        </>
      ) : null}

      <View style={{ height: spacing.sm }} />
      <UiInput
        label={t('keyPeople.form.email.label')}
        required={needsEmail}
        optional={needsEmail ? null : t('business.optional')}
        value={entry.email}
        onChangeText={(email) => onChange({ email })}
        placeholder={t('keyPeople.form.email.placeholder')}
        keyboardType="email-address"
        autoCapitalize="none"
        error={emailInvalid ? t('keyPeople.form.email.invalid') : null}
        helper={
          needsEmail && entry.email.trim() === ''
            ? t('keyPeople.form.email.requiredHint')
            : !needsEmail && !corp
              ? t('keyPeople.form.email.hintPerson')
              : undefined
        }
      />

      {/* What actually happens to a company on this list, stated as a callout
          rather than buried in a field helper, because it answers the question
          every applicant has at this exact point ("is the company going to be
          asked for a selfie?"). Deliberately OUR facts, not a promise of a
          nested KYB we do not run. Mirrors the web SDK's callout. */}
      {corp ? (
        <View
          style={{
            marginTop: spacing.md,
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: 10,
            borderRadius: radius.sm,
            backgroundColor: colors.primary50,
            padding: 12,
          }}
        >
          <View style={{ marginTop: 2 }}>
            <Icon name="info" size={16} color={colors.primary} />
          </View>
          <UiText variant="bodyMedium" color={colors.textSecondary} style={{ flex: 1 }}>
            {corporateKyb ? t('keyPeople.form.corporate.kyb') : t('keyPeople.form.corporate.screening')}
          </UiText>
        </View>
      ) : null}
    </View>
  );
}
