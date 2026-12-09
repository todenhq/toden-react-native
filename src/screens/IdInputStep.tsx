import React, { useMemo, useState } from 'react';
import { View } from 'react-native';

import { spacing } from '../config/theme';
import { ID_TYPES, translatedIdTypeDefinition } from '../config/idTypes';
import { isPhoneIdType, validateIdNumber } from '../services/validators';
import type { IdType } from '../types/config';
import { useEffectiveCountry, useFlowState, useVerificationConfig } from '../components/runtime';
import { UiText } from '../components/Typography';
import { UiInput } from '../components/UiInput';
import { UiButton } from '../components/UiButton';
import { useText } from '../i18n/useText';
import type { TextFn } from '../i18n/types';

// Number-only ID entry (BVN / NIN / vNIN) — 1:1 with the Flutter SDK's
// IdInputScreen. Client-side format validation only; no OCR pre-fill. The step
// title/description live in the header.

function hintFor(def: { label: string; inputLabel?: string; digits?: number } | null, t: TextFn): string {
  if (!def) return t('selectDocument.idInput.placeholderGeneric');
  // e.g. Tax ID is looked up by the person's NIN — ask for what they type.
  const idLabel = def.inputLabel ?? def.label;
  if (def.digits != null) return t('selectDocument.idInput.placeholderDigits', { digits: def.digits, idLabel });
  return t('selectDocument.idInput.placeholder', { idLabel });
}

export function IdInputStep(): React.ReactElement {
  const config = useVerificationConfig();
  const t = useText();
  const country = useEffectiveCountry();
  const selectedIdType = useFlowState((s) => s.selectedIdType);
  const storedIdNumber = useFlowState((s) => s.idNumber);
  const setIdNumber = useFlowState((s) => s.setIdNumber);
  const nextStep = useFlowState((s) => s.nextStep);

  // Seeded from the store so a back-and-forward through the flow never loses
  // what was already typed — everything persists until submission, or until
  // the user themselves changes it (mirrors web + Flutter).
  const [value, setValue] = useState(storedIdNumber ?? '');
  const [error, setError] = useState<string | null>(null);

  // Named in the flow's language (config/idTypes.ts documentName).
  const def = useMemo(() => {
    const found = Object.values(ID_TYPES).flat().find((d) => d.key === selectedIdType);
    return found ? translatedIdTypeDefinition(found, t) : null;
  }, [selectedIdType, t]);
  const isDigits = def?.digits !== undefined;
  const isPhone = isPhoneIdType(selectedIdType);

  const valid = useMemo(() => {
    if (!selectedIdType || !value.trim()) return false;
    return validateIdNumber(country, selectedIdType as IdType, value, t).valid;
  }, [country, selectedIdType, value, t]);

  const handleChange = (text: string) => {
    // Match Flutter: BVN/NIN are digits-only.
    const next = isDigits ? text.replace(/[^0-9]/g, '') : text;
    setValue(next);
    // Write-through to the store as they type — a back-swipe mid-entry must
    // not cost them the digits they already entered.
    setIdNumber(next);
    if (selectedIdType && next.trim()) {
      const result = validateIdNumber(country, selectedIdType as IdType, next, t);
      setError(result.valid ? null : result.message ?? null);
    } else {
      setError(null);
    }
  };

  const handleContinue = () => {
    if (!valid) return;
    setIdNumber(value.trim());
    nextStep();
  };

  return (
    <View>
      {def ? (
        <UiText variant="label" style={{ marginBottom: spacing.sm }}>
          {def.inputLabel ?? def.label}
        </UiText>
      ) : null}
      <UiInput
        value={value}
        onChangeText={handleChange}
        placeholder={hintFor(def, t)}
        error={error}
        keyboardType={isPhone ? 'phone-pad' : isDigits ? 'number-pad' : 'default'}
        autoCapitalize={isDigits || isPhone ? 'none' : 'characters'}
        maxLength={def?.digits}
        autoFocus
      />
      <View style={{ height: spacing.xl }} />
      <UiButton label={t('common.continue')} onPress={valid ? handleContinue : undefined} disabled={!valid} />
    </View>
  );
}
