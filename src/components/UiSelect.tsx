import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';

import { radius, sizing, spacing } from '../config/theme';
import { useTheme } from './runtime';
import { useInputFontFamily } from './fonts';
import { UiText } from './Typography';
import { Icon } from './Icon';
import { FloatingSheet } from './glass/FloatingSheet';
import { useFieldControl } from './UiField';
import { useText } from '../i18n/useText';

// ---------------------------------------------------------------------------
// The select field — a collapsed value that opens a sheet of options.
//
// The counterpart to OptionRow, not a replacement: OptionRow lays every choice
// out because the choices ARE the information (which ID type, which country).
// A select is for the case where the field is a detail on a form full of other
// fields — the proof-of-address document kind sits above an upload zone, and
// four stacked cards there push the actual task off the screen.
//
// Mirrors the Flutter SDK's UiSelect so the two platforms present the same
// control for the same job.
// ---------------------------------------------------------------------------

export interface UiSelectOption<T> {
  value: T;
  label: string;
  /** Something before the label — a flag, an icon. */
  leading?: React.ReactNode;
  /** What the closed field shows before the label instead of `leading`, when the sheet's is too big for the field (a bank's logo). */
  selectedLeading?: React.ReactNode;
  /**
   * Secondary line under the label, shown in the SHEET only — the collapsed
   * field stays as short as its label. Currency codes need it: "GHS" and
   * "GMD" are one letter apart and mean different money.
   */
  description?: string;
  /** A last choice set apart after a hairline, offered whatever the search
   *  ("My state or region isn't listed"). */
  footer?: boolean;
}

export function UiSelect<T extends string | number>({
  value,
  options,
  onChange,
  hint: hintProp,
  sheetTitle,
  enabled = true,
  height,
  compact = false,
  searchable = false,
}: {
  value: T | null | undefined;
  options: Array<UiSelectOption<T>>;
  onChange: (value: T) => void;
  /** Shown when nothing is selected yet. */
  hint?: string;
  /** Sheet header; falls back to `hint`. */
  sheetTitle?: string;
  enabled?: boolean;
  /**
   * Fixes the field's height. Needed when the select sits beside another
   * control (the questionnaire's currency next to its amount) — vertical
   * padding alone leaves the two boxes different heights.
   */
  height?: number;
  /**
   * Shrink to the width of the value instead of filling the row — the inline
   * variant (the questionnaire's currency beside its amount). Without it the
   * label competes for a fixed width and a code like "NGN" gets ellipsised to
   * "N…". Mirrors the Flutter SDK's `compact`.
   */
  compact?: boolean;
  /**
   * Pin a search field to the top of the sheet, filtering options by label —
   * for lists too long to scroll (the every-ISO-country selects). Mirrors the
   * Flutter SDK's `searchable`.
   */
  searchable?: boolean;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const hint = hintProp ?? t('general.select.placeholder');
  // TextInput does not inherit fontFamily in RN — set it or the search field
  // (and its placeholder) renders in the system face.
  const fontFamily = useInputFontFamily();
  const { height: windowHeight } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const keyboard = useKeyboardHeight(open && searchable);

  // Inside a UiField the field's box draws the edge and the states, and a tap
  // anywhere on it opens the sheet (the web SDK's select in its Field).
  const field = useFieldControl();
  useEffect(() => {
    if (!field) return undefined;
    field.setActivate(() => {
      if (enabled && options.length > 0) setOpen(true);
    });
    return () => field.setActivate(null);
  }, [field, enabled, options.length]);

  const selected = options.find((o) => o.value === value) ?? null;
  const normalized = query.trim().toLowerCase();
  const visible =
    searchable && normalized !== ''
      ? options.filter((o) => o.footer || o.label.toLowerCase().includes(normalized))
      : options;

  return (
    <>
      <Pressable
        onPress={() => {
          if (enabled && options.length > 0) setOpen(true);
        }}
        disabled={!enabled}
        accessibilityRole="button"
        accessibilityState={{ disabled: !enabled, expanded: open }}
        accessibilityLabel={field ? `${field.accessibilityLabel}, ${selected?.label ?? hint}` : (selected?.label ?? hint)}
        accessibilityHint={field?.accessibilityHint}
        style={
          field
            ? {
                // Bare in the field's box: it fills the box's height (48 less
                // its border), so the touch target is the whole row.
                flexDirection: 'row',
                alignItems: 'center',
                minHeight: sizing.inputHeight - 2,
                opacity: enabled ? 1 : 0.6,
              }
            : {
                flexDirection: 'row',
                alignItems: 'center',
                // 17 + the 1px border puts the text where UiInput's sits (its padding
                // allows for a 2px focus border), so a select and a field stacked
                // in a form start their text at the same place.
                paddingHorizontal: spacing.md + 1,
                // One fixed height, the inputs' (the web select is h-12 too), so the
                // field never grows when a value with a logo is picked (a bank).
                height: height ?? sizing.inputHeight,
                borderRadius: radius.sm,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: enabled ? colors.background : colors.backgroundSecondary,
                opacity: enabled ? 1 : 0.6,
                ...(compact ? { alignSelf: 'flex-start' as const } : null),
              }
        }
      >
        {selected && (selected.selectedLeading ?? selected.leading) ? (
          <>
            {selected.selectedLeading ?? selected.leading}
            <View style={{ width: spacing.sm }} />
          </>
        ) : null}
        <UiText
          variant="body"
          color={selected ? undefined : colors.textMuted}
          // Compact sizes to its content, so the value is never ellipsised.
          style={compact ? undefined : { flex: 1 }}
          numberOfLines={1}
        >
          {selected?.label ?? hint}
        </UiText>
        <View style={{ width: spacing.sm }} />
        {/* The web SDK's up-and-down arrows at half strength, not a caret. */}
        <View style={{ opacity: 0.5 }}>
          <Icon name="chevrons-up-down" size={16} color={colors.textDark} />
        </View>
      </Pressable>

      <FloatingSheet
        visible={open}
        onClose={() => {
          setOpen(false);
          setQuery('');
        }}
        // Long option lists stay inside the sheet and scroll.
        maxHeight={windowHeight * 0.6}
        // A searchable sheet keeps its height as the results narrow and rides
        // above the keyboard, so the results stay in sight while typing (user
        // report 2026-11-28: one bank left sank the sheet behind the keys).
        fill={searchable}
        bottomOffset={searchable ? keyboard : 0}
        closeLabel={t('general.select.close', { title: sheetTitle ?? hint })}
        title={sheetTitle ?? hint}
        // The select keeps its own style (user, 2026-12-02).
        classicHeader
      >
            {searchable ? (
              // Pinned above the list, so it stays put while results scroll.
              <View
                // The country picker's search row (DialCodePicker; user,
                // 2026-12-02): a plain row with a hairline under it.
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  height: 44,
                  paddingHorizontal: 12,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: colors.border,
                }}
              >
                <Icon name="search" size={16} color={colors.textSecondary} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder={t('general.select.search')}
                  placeholderTextColor={colors.textMuted}
                  autoCorrect={false}
                  autoCapitalize="none"
                  selectionColor={colors.primary}
                  style={{ flex: 1, height: '100%', padding: 0, color: colors.textDark, fontSize: 16, fontFamily }}
                />
                {query !== '' ? (
                  <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel={t('general.select.clearSearch')}>
                    <Icon name="x" size={16} color={colors.textMuted} />
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            <ScrollView
              style={searchable ? { flex: 1 } : undefined}
              bounces={false}
              keyboardShouldPersistTaps="handled"
              // The floating shell has no bottom padding of its own, so the
              // last option must not sit flush against the rounded corner.
              // The country picker's list padding (the web's p-1.5, pb-6).
              contentContainerStyle={{ padding: 6, paddingBottom: spacing.lg }}
            >
              {visible.every((o) => o.footer) ? (
                <UiText
                  variant="bodySmall"
                  color={colors.textMuted}
                  style={{ padding: spacing.md, textAlign: 'center' }}
                >
                  {t('general.select.noMatches')}
                </UiText>
              ) : null}
              {visible.map((option, i) => {
                const isSelected = option.value === value;
                return (
                  <React.Fragment key={`${String(option.value)}:${option.label}`}>
                  {option.footer && i > 0 ? (
                    <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 6 }} />
                  ) : null}
                  <Pressable
                    onPress={() => {
                      setOpen(false);
                      setQuery('');
                      if (!isSelected) onChange(option.value);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isSelected }}
                    // The country picker's row (DialCodeRow; user, 2026-12-02):
                    // 56pt, rounded, the current answer filled rather than
                    // ticked, a fill under the finger too.
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      minHeight: 56,
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      borderRadius: radius.xs,
                      backgroundColor: isSelected || pressed ? colors.backgroundSecondary : 'transparent',
                    })}
                  >
                    {option.leading ? (
                      <>
                        {option.leading}
                        <View style={{ width: 12 }} />
                      </>
                    ) : null}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <UiText variant="body" style={{ fontWeight: isSelected ? '500' : '400' }}>
                        {option.label}
                      </UiText>
                      {option.description ? (
                        <UiText
                          variant="bodySmall"
                          color={colors.textSecondary}
                          numberOfLines={1}
                        >
                          {option.description}
                        </UiText>
                      ) : null}
                    </View>

                  </Pressable>
                  </React.Fragment>
                );
              })}
            </ScrollView>
      </FloatingSheet>
    </>
  );
}

/** The raised keyboard's height while [active], else 0. iOS reports 'will' events early enough to move before the keys land; Android only 'did'. */
function useKeyboardHeight(active: boolean): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (!active) {
      setHeight(0);
      return undefined;
    }
    const shown = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setHeight(e.endCoordinates.height));
    const hidden = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setHeight(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [active]);
  return height;
}
