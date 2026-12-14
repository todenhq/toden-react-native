import React, { useEffect, useRef } from 'react';
import { TextInput, type KeyboardTypeOptions, type TextInputProps } from 'react-native';

import { sizing } from '../config/theme';
import { useInputFontFamily } from './fonts';
import { useTheme } from './runtime';
import { useFieldControl } from './UiField';

// ---------------------------------------------------------------------------
// The bare text box inside a UiField's box: no border, no padding of its own
// (the box draws both), named by the field's label, and reporting its focus
// and blur to the field so the box shows the focus ring and the error waits
// for the person to leave. The web SDK's Input inside its Field.
// ---------------------------------------------------------------------------

export interface FieldTextInputProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: 'none' | 'characters' | 'words' | 'sentences';
  /** Off for proper nouns and identifiers: autocorrect rewrites them. */
  autoCorrect?: boolean;
  /** The platform's autofill hints (web autocomplete). */
  autoComplete?: TextInputProps['autoComplete'];
  textContentType?: TextInputProps['textContentType'];
  autoFocus?: boolean;
  /** Overrides the field's name: a second box in one field ("Other"). */
  accessibilityLabel?: string;
  /** Whether a tap on the field's box focuses this box (the field's main control). */
  activatedByBox?: boolean;
  /** The text box itself, for a caller that moves focus back to it. */
  inputRef?: React.Ref<TextInput>;
}

export function FieldTextInput({
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  autoCapitalize = 'none',
  autoCorrect = true,
  autoComplete,
  textContentType,
  autoFocus = false,
  accessibilityLabel,
  activatedByBox = true,
  inputRef,
}: FieldTextInputProps): React.ReactElement {
  const { colors } = useTheme();
  // TextInput does not inherit fontFamily in RN: set it or the text and the
  // placeholder render in the system face beside brand-font text.
  const fontFamily = useInputFontFamily();
  const field = useFieldControl();
  const ref = useRef<TextInput>(null);

  useEffect(() => {
    if (!field || !activatedByBox) return undefined;
    field.setActivate(() => ref.current?.focus());
    return () => field.setActivate(null);
  }, [field, activatedByBox]);

  return (
    <TextInput
      ref={(node) => {
        ref.current = node;
        if (typeof inputRef === 'function') inputRef(node);
        else if (inputRef) (inputRef as React.MutableRefObject<TextInput | null>).current = node;
      }}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.textMuted}
      keyboardType={keyboardType}
      autoCapitalize={autoCapitalize}
      autoCorrect={autoCorrect}
      spellCheck={autoCorrect}
      autoComplete={autoComplete}
      textContentType={textContentType}
      autoFocus={autoFocus}
      selectionColor={colors.primary}
      accessibilityLabel={accessibilityLabel ?? field?.accessibilityLabel}
      accessibilityHint={field?.accessibilityHint}
      onFocus={field?.onFocus}
      onBlur={field?.onBlur}
      style={{
        // Fills the box's height (48 less its border), so the whole box is
        // the text's target and the touch target is never under 44.
        minHeight: sizing.inputHeight - 2,
        paddingVertical: 0,
        paddingHorizontal: 0,
        color: colors.textDark,
        fontSize: 16,
        fontFamily,
      }}
    />
  );
}
