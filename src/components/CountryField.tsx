import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme } from './runtime';
import { UiText } from './Typography';
import { FlagMark } from './CountryFlag';
import { DialCodePicker, type DialCodeOption } from './DialCodePicker';
import { Icon } from './Icon';
import { useText } from '../i18n/useText';

// ---------------------------------------------------------------------------
// A country select field: a UiSelect-styled collapsed trigger (flag + name
// + chevron) that opens THE country sheet — the phone field's dial-code picker
// minus the dial codes (keyboard-aware, autofocused search, results pinned
// above the keys). Used wherever a country is picked from a flat list (the
// key-person "where their ID was issued", the KYB "Country of registration"),
// so every country picker in the flow feels identical.
// ---------------------------------------------------------------------------

export function CountryField({
  value,
  options,
  onChange,
  geoCountry,
  grouped,
  placeholder: placeholderProp,
  searchPlaceholder: searchPlaceholderProp,
}: {
  /** ISO-2 of the current pick; empty/null shows the placeholder. */
  value: string | null;
  /** The pickable countries — all ISO, or a workflow's registry subset. */
  options: DialCodeOption[];
  onChange: (code: string) => void;
  /** The visitor's inferred country, pinned on top of the sheet as "Your location". */
  geoCountry?: string | null;
  /** Region headers between the rows, the country-select step's way. */
  grouped?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const placeholder = placeholderProp ?? t('general.country.placeholder');
  const searchPlaceholder = searchPlaceholderProp ?? t('general.country.search');
  const [open, setOpen] = useState(false);
  const name = value ? (options.find((o) => o.code === value)?.name ?? value) : null;

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={name ?? placeholder}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: spacing.md,
          // The 32px flag mark takes the height the text line and padding do
          // without it, so the field keeps its height either way.
          paddingVertical: value ? 11 : spacing.md,
          borderRadius: radius.sm,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.background,
        }}
      >
        {value ? (
          <>
            <FlagMark country={value} size={32} />
            <View style={{ width: spacing.sm }} />
          </>
        ) : null}
        <UiText
          variant="body"
          color={name ? undefined : colors.textMuted}
          style={{ flex: 1 }}
          numberOfLines={1}
        >
          {name ?? placeholder}
        </UiText>
        <View style={{ width: spacing.sm }} />
        <Icon name="chevron-down" size={18} color={colors.textSecondary} />
      </Pressable>

      <DialCodePicker
        visible={open}
        options={options}
        selected={value ?? ''}
        pinned={geoCountry}
        grouped={grouped}
        searchPlaceholder={searchPlaceholder}
        onPick={(code) => {
          setOpen(false);
          onChange(code);
        }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
