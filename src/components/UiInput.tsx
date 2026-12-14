import React, { useState } from 'react';
import {
  TextInput,
  View,
  type KeyboardTypeOptions,
  type TextInputProps,
} from 'react-native';

type FocusHandler = NonNullable<TextInputProps['onFocus']>;
type BlurHandler = NonNullable<TextInputProps['onBlur']>;

import { radius, sizing, spacing } from '../config/theme';
import { spokenFieldName } from '../config/fieldState';
import { useText } from '../i18n/useText';
import { useTheme } from './runtime';
import { useInputFontFamily } from './fonts';
import { UiText } from './Typography';
import { FieldLabel } from './UiField';

// Branded text input with label, helper, and error states. Mirrors the Flutter
// SDK's UiInput.

export interface UiInputProps {
  value: string;
  onChangeText: (text: string) => void;
  label?: string;
  /** A field the flow will not continue without. The label stays plain (no
   *  asterisk, user decision 2026-12-11); the field is spoken as "Required". */
  required?: boolean;
  /** The "Optional" pill beside the label (`business.optional`), for a field
   *  that may be left empty. Null or absent when it is required. */
  optional?: string | null;
  placeholder?: string;
  error?: string | null;
  helper?: string;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: 'none' | 'characters' | 'words';
  maxLength?: number;
  editable?: boolean;
  /** Focus the field on mount (matches the Flutter SDK's id-input autofocus). */
  autoFocus?: boolean;
  /**
   * Rendered inside the field, before the text — a search glyph, typically.
   * When set, the BORDER moves to a wrapping row and the TextInput itself is
   * drawn borderless, since the icon has to sit inside the same outline.
   */
  prefix?: React.ReactNode;
  /** Rendered inside the field, after the text — a unit like "%". Same
   *  bordered-row treatment as `prefix`. */
  suffix?: React.ReactNode;
  /** Field height override — the results filter runs at 40 where every other
   *  input is 48, matching the web SDK's h-10 filter beside h-12 inputs. */
  height?: number;
  /** Text size override, for the compact filter (web: text-sm = 14). */
  fontSize?: number;
  /**
   * Off for proper-noun fields (company names, registration numbers): iOS
   * autocorrect rewrites them right before the person submits, so a search
   * for the company they typed silently becomes a search for a word the
   * keyboard preferred. Defaults on, like the platform.
   */
  autoCorrect?: boolean;
  /** Multi-line entry (directions, notes): three visible lines, text anchored
   *  to the top on Android (which centres multiline text by default). */
  multiline?: boolean;
  onFocus?: FocusHandler;
  onBlur?: BlurHandler;
  /** At the end of the label row: a small tool for the field (the tester's Test data). */
  labelAccessory?: React.ReactNode;
  /** The text input, to move focus back to it. */
  inputRef?: React.Ref<TextInput>;
}

export function UiInput({
  value,
  onChangeText,
  label,
  required = false,
  optional,
  placeholder,
  error,
  helper,
  keyboardType = 'default',
  autoCapitalize = 'none',
  maxLength,
  editable = true,
  multiline = false,
  autoFocus = false,
  prefix,
  suffix,
  height,
  fontSize,
  autoCorrect = true,
  onFocus,
  onBlur,
  labelAccessory,
  inputRef,
}: UiInputProps): React.ReactElement {
  const { colors } = useTheme();
  // TextInput does not inherit fontFamily in RN — set it or the field (and its
  // placeholder) renders in the system face beside brand-font text.
  const fontFamily = useInputFontFamily();
  const [focused, setFocused] = useState(false);
  const t = useText();
  // The label row is hidden from assistive technology and the field carries
  // its name instead, with "Optional" or "Required" after it (UiField's way).
  const accessibilityLabel = label
    ? spokenFieldName(label, optional, required, t('general.field.required'))
    : undefined;

  // Mirror the Flutter SDK's UiInput border states:
  //   focused + error → error / 2px   ·   focused → primary / 2px
  //   error           → error / 1.5px ·   default → border / 1px
  const borderColor = error ? colors.error : focused ? colors.primary : colors.border;
  const borderWidth = focused ? 2 : error ? 1.5 : 1;

  const handleFocus: FocusHandler = (e) => {
    setFocused(true);
    onFocus?.(e);
  };
  const handleBlur: BlurHandler = (e) => {
    setFocused(false);
    onBlur?.(e);
  };

  return (
    <View>
      {label && labelAccessory ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 10 }}>
          <View style={{ flex: 1 }}>
            <FieldLabel label={label} optional={optional} spoken={false} gap={0} />
          </View>
          {labelAccessory}
        </View>
      ) : label ? (
        <FieldLabel label={label} optional={optional} spoken={false} />
      ) : null}
      {prefix || suffix ? (
        // Border on the ROW so the adornment sits inside the same outline as
        // the text. Same border/padding arithmetic as below, kept in step.
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            height: height ?? sizing.inputHeight,
            borderWidth,
            borderColor,
            borderRadius: radius.sm,
            paddingHorizontal: spacing.md + (2 - borderWidth),
            backgroundColor: colors.background,
          }}
        >
          {prefix}
          {prefix ? <View style={{ width: spacing.sm }} /> : null}
          <TextInput
            ref={inputRef}
            value={value}
            onChangeText={onChangeText}
            placeholder={placeholder}
            placeholderTextColor={colors.textMuted}
            keyboardType={keyboardType}
            autoCapitalize={autoCapitalize}
            autoCorrect={autoCorrect}
            spellCheck={autoCorrect}
            maxLength={maxLength}
            editable={editable}
            autoFocus={autoFocus}
            accessibilityLabel={accessibilityLabel}
            onFocus={handleFocus}
            onBlur={handleBlur}
            style={{ flex: 1, height: '100%', color: colors.textDark, fontSize: fontSize ?? 16, fontFamily }}
          />
          {suffix ? <View style={{ width: spacing.sm }} /> : null}
          {suffix}
        </View>
      ) : (
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          spellCheck={autoCorrect}
          maxLength={maxLength}
          editable={editable}
          autoFocus={autoFocus}
          multiline={multiline}
          numberOfLines={multiline ? 3 : 1}
          textAlignVertical={multiline ? 'top' : 'center'}
          accessibilityLabel={accessibilityLabel}
          onFocus={handleFocus}
          onBlur={handleBlur}
          style={{
            height: height ?? (multiline ? sizing.inputHeight * 2 : sizing.inputHeight),
            borderWidth,
            borderColor,
            borderRadius: radius.sm,
            // Keep text from shifting when the border thickens on focus: pad so
            // (border + padding) stays constant across states (max border = 2).
            paddingHorizontal: spacing.md + (2 - borderWidth),
            color: colors.textDark,
            backgroundColor: colors.background,
            fontSize: fontSize ?? 16,
            fontFamily,
          }}
        />
      )}
      {error ? (
        <UiText variant="bodySmall" color={colors.error} style={{ marginTop: spacing.xs }}>
          {error}
        </UiText>
      ) : helper ? (
        <UiText variant="bodySmall" style={{ marginTop: spacing.xs }}>
          {helper}
        </UiText>
      ) : null}
    </View>
  );
}
