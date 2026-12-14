import React from 'react';
import { View } from 'react-native';

import { UiInput } from '../components/UiInput';
import { UiSelect } from '../components/UiSelect';
import { FieldLabel } from '../components/UiField';
import { UiText } from '../components/Typography';
import { useTheme } from '../components/theme-provider';
import { spacing } from '../config/theme';
import { bankAccountSelectHint, type BankAccountField } from '../config/bankAccount';
import { useText } from '../i18n/useText';

// One field the bank account step asks for, drawn from the server's
// description of it (config/bankAccount.ts BankAccountField): a number, some
// text, or a choice.

export function BankAccountFieldInput({
  field,
  value,
  error,
  onChange,
}: {
  field: BankAccountField;
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  if (field.kind === 'select') {
    return (
      <View>
        {/* Every field the bank asks for is required: a plain label, spoken
            "Required", never an asterisk (the SDK's label convention). */}
        <FieldLabel label={field.label} required />
        <UiSelect
          value={value || undefined}
          hint={bankAccountSelectHint(field, t)}
          sheetTitle={field.label}
          options={(field.options ?? []).map((o) => ({ value: o.value, label: o.label }))}
          onChange={onChange}
        />
        {error ? <UiText variant="bodySmall" style={{ marginTop: spacing.xs, color: colors.error }}>{error}</UiText> : null}
      </View>
    );
  }
  return (
    <UiInput
      label={field.label}
      required
      value={value}
      onChangeText={onChange}
      keyboardType={field.kind === 'digits' ? 'number-pad' : 'default'}
      autoCapitalize={field.kind === 'text' ? 'characters' : 'none'}
      autoCorrect={false}
      // Room for the spaces and dashes people type in long numbers.
      maxLength={field.maxLength ? field.maxLength + 6 : undefined}
      placeholder={field.placeholder}
      helper={field.hint}
      error={error ?? null}
    />
  );
}
