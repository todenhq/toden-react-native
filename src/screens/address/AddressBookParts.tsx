import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { radius, spacing } from '../../config/theme';
import { useTheme } from '../../components/runtime';
import { UiText } from '../../components/Typography';
import { Icon, type IconName } from '../../components/Icon';
import { savedAddressLine, type SavedAddress } from '../../lib/address-book';
import { useText } from '../../i18n/useText';
import { SheetIntro, SheetNote, sheetCardBox, sheetRowPadding, useSheetInset } from '../../components/SheetParts';

// The saved address sheets' pieces, shared with the address book step.
// A MIRROR of the web SDK's steps/address/AddressBookParts.tsx.

/** A sheet's opening and its note: the shared sheet pieces (components/SheetParts). */
export function SheetHeading({
  icon,
  title,
  description,
}: {
  icon: IconName;
  title: string;
  description: string;
}): React.ReactElement {
  return <SheetIntro icon={icon} title={title} description={description} />;
}
export { SheetNote };

/** The saved addresses as a single-choice list: the chip intro's soft
 *  grouped card, a round tinted tile leading each row, a hairline between.
 *  In the sheet it runs to the sheet's edges, as every SheetCard does. */
export function SavedAddressList({
  addresses,
  selected,
  onSelect,
}: {
  addresses: SavedAddress[];
  selected: string | null;
  onSelect: (entryId: string) => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const inset = useSheetInset();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('address.book.pick.title')}
      style={{ ...sheetCardBox(inset), backgroundColor: colors.surfaceSoft, overflow: 'hidden' }}
    >
      {addresses.map((a, i) => {
        const on = a.entryId === selected;
        const line = savedAddressLine(a) || a.countryCode || '';
        return (
          <Pressable
            key={a.entryId}
            onPress={() => onSelect(a.entryId)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={line}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              ...sheetRowPadding(inset),
              borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth,
              borderTopColor: colors.border,
              backgroundColor: on || pressed ? `${colors.primary}14` : 'transparent',
            })}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: radius.full,
                backgroundColor: `${colors.primary}24`,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="map-pin" size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <UiText variant="heading3" color={colors.textDark} numberOfLines={2}>
                {line}
              </UiText>
              {a.presenceStatus === 'verified' ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                  <Icon name="map-pin-check" size={14} color={colors.success} />
                  <UiText variant="bodySmall" color={colors.success}>
                    {t('address.book.presence.verified')}
                  </UiText>
                </View>
              ) : null}
            </View>
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                borderWidth: 2,
                borderColor: on ? colors.primary : colors.gray400,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The saved address already picked (returning to this step). */
export function ChosenAddress({ label, area }: { label: string | null; area: string | null }): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  return (
    <View
      style={{
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: `${colors.primary}33`,
        backgroundColor: `${colors.primary}0F`,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.md,
      }}
    >
      <View
        style={{
          alignSelf: 'flex-start',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          borderRadius: radius.full,
          backgroundColor: `${colors.primary}1A`,
          paddingHorizontal: 10,
          paddingVertical: 4,
        }}
      >
        <Icon name="book-user" size={12} color={colors.primary} />
        <UiText
          variant="bodySmall"
          color={colors.primary}
          style={{ fontSize: 11, fontWeight: '600', letterSpacing: 0.8 }}
        >
          {t('address.book.chosen.badge').toUpperCase()}
        </UiText>
      </View>
      <UiText variant="body" style={{ marginTop: spacing.sm, fontWeight: '600' }}>
        {savedAddressLine({ label, area })}
      </UiText>
    </View>
  );
}
