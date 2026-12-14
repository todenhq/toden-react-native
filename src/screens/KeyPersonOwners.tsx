import React from 'react';
import { Pressable, View } from 'react-native';

import { spacing, radius } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { UiInput } from '../components/UiInput';
import { FieldLabel } from '../components/UiField';
import { emptyKeyPersonOwner, type KeyPersonOwnerEntry } from '../config/keyPeople';
import { useText } from '../i18n/useText';

const MAX_OWNERS = 10;

// Who owns this company.
//
// A beneficial owner is a natural person, so a corporate shareholder is a
// branch of the ownership chain that stops at a legal entity. Where the company
// is registered somewhere we can look up, the server follows it. Where it is
// not — a foreign parent, an offshore vehicle — this is the only route to the
// people above it, and asking is better than recording nothing.
//
// Deliberately short: a name and a share. Everything else about them is
// unknowable to the person filling in this form, and a longer list is one
// people abandon.

export function KeyPersonOwners({
  owners,
  onChange,
  companyName,
}: {
  owners: KeyPersonOwnerEntry[];
  onChange: (owners: KeyPersonOwnerEntry[]) => void;
  companyName: string;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const company = companyName.trim();
  const patch = (index: number, next: Partial<KeyPersonOwnerEntry>) =>
    onChange(owners.map((o, i) => (i === index ? { ...o, ...next } : o)));

  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radius.lg,
        padding: spacing.md,
      }}
    >
      {/* The label convention: the title plain, the "Optional" pill beside it. */}
      <FieldLabel
        label={company ? t('keyPeople.form.owners.title', { company }) : t('keyPeople.form.owners.titleUnnamed')}
        optional={t('business.optional')}
        variant="bodySmall"
        textStyle={{ fontWeight: '600' }}
        gap={0}
      />
      <UiText variant="bodySmall" color={colors.textSecondary} style={{ marginTop: 2 }}>
        {t('keyPeople.form.owners.description')}
      </UiText>

      {owners.map((owner, index) => (
        <View key={index} style={{ marginTop: spacing.sm }}>
          <UiInput
            label={t('keyPeople.form.owners.ownerLabel', { number: index + 1 })}
            value={owner.name}
            onChangeText={(name) => patch(index, { name })}
            placeholder={t('keyPeople.form.owners.namePlaceholder')}
            autoCapitalize="words"
          />
          <View style={{ height: spacing.xs }} />
          <UiInput
            label={t('keyPeople.form.owners.shareLabel')}
            optional={t('business.optional')}
            value={owner.ownershipPct}
            onChangeText={(ownershipPct) => patch(index, { ownershipPct })}
            placeholder={t('keyPeople.form.owners.sharePlaceholder')}
            keyboardType="decimal-pad"
            suffix={
              <UiText variant="bodySmall" color={colors.textMuted}>
                %
              </UiText>
            }
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('keyPeople.form.owners.removeLabel', { number: index + 1 })}
            onPress={() => onChange(owners.filter((_, i) => i !== index))}
            style={{ paddingVertical: spacing.xs, alignSelf: 'flex-start' }}
          >
            <UiText variant="bodySmall" color={colors.error}>
              {t('keyPeople.form.owners.remove')}
            </UiText>
          </Pressable>
        </View>
      ))}

      {owners.length < MAX_OWNERS ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => onChange([...owners, emptyKeyPersonOwner()])}
          style={{
            marginTop: spacing.sm,
            height: 40,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <UiText variant="bodySmall" style={{ fontWeight: '600' }} color={colors.primary}>
            {owners.length === 0 ? t('keyPeople.form.owners.add') : t('keyPeople.form.owners.addAnother')}
          </UiText>
        </Pressable>
      ) : null}
    </View>
  );
}
