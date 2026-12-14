import React from 'react';
import { View } from 'react-native';

import { UiField } from '../components/UiField';
import { FieldTextInput } from '../components/FieldTextInput';
import { spacing } from '../config/theme';
import { useText } from '../i18n/useText';
import type { BusinessProductDef } from '../config/business';
import type { RegistrationHint } from '../config/registrationHint';

// The registration number and the registered name. Shared by the first screen
// of the business step (when the number IS the question: search off, refused
// or "enter the number") and the second, where the register's answer is
// confirmed. Mirrors the web SDK's BusinessNumberFields. The step's one label
// convention (components/UiField.tsx): a required field has a plain label, an
// optional one the "Optional" pill. The number is always required; the name
// when the workflow asks for it or the details are typed in.

export function BusinessNumberInputs({
  productDef,
  regHint,
  number,
  numberValid,
  formatOk,
  name,
  showName,
  requireName,
  onNumber,
  onName,
}: {
  productDef: BusinessProductDef;
  regHint: RegistrationHint;
  number: string;
  numberValid: boolean;
  formatOk: boolean;
  name: string;
  showName: boolean;
  requireName: boolean;
  onNumber: (value: string) => void;
  onName: (value: string) => void;
}): React.ReactElement {
  const t = useText();
  const isTin = productDef.inputLabel === 'TIN';
  // The format error waits until the person leaves the box (UiField): "RC2"
  // is not wrong, it is unfinished. The registry tip holds the line until then.
  const numberError =
    number !== '' && !numberValid
      ? (!formatOk && regHint.formatError) ||
        t(isTin ? 'business.details.invalidTin' : 'business.details.invalidRegistrationNumber')
      : null;
  return (
    <View>
      <UiField
        label={t(isTin ? 'business.details.tinLabel' : 'business.details.registrationNumberLabel')}
        hint={regHint.tip}
        error={numberError}
        prefilled={number !== ''}
      >
        <FieldTextInput
          value={number}
          onChangeText={onNumber}
          placeholder={regHint.placeholder}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          textContentType="none"
        />
      </UiField>
      {showName ? (
        <>
          <View style={{ height: spacing.md }} />
          <UiField
            label={t('business.details.nameLabel')}
            optional={requireName ? null : t('business.optional')}
          >
            <FieldTextInput
              value={name}
              onChangeText={onName}
              placeholder={t('business.details.namePlaceholder')}
              autoCorrect={false}
              autoComplete="organization"
              textContentType="organizationName"
            />
          </UiField>
        </>
      ) : null}
    </View>
  );
}
