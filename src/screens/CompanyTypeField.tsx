import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FieldTextInput } from '../components/FieldTextInput';
import { UiSelect } from '../components/UiSelect';
import { useTheme, useVerificationStore } from '../components/runtime';
import { useText } from '../i18n/useText';
import {
  COMPANY_TYPE_OTHER,
  companyTypeAfterPick,
  companyTypeSelection,
  loadCompanyTypes,
} from '../config/companyTypes';

// ---------------------------------------------------------------------------
// The company type, as a choice of the register country's own types.
//
// Where the country has a catalogue of company types, the field is the select
// the rest of the form uses, listing them in their own names plus "Other",
// which opens a text box for anything else. Where it has none, or the
// catalogue is unreachable, it is the plain text box. Split from
// CompanyInfoFields (200-line rule); the rules live in config/companyTypes.ts.
// Mirrors the web SDK's CompanyTypeField and the Flutter SDK's
// BusinessCompanyTypeField.
// ---------------------------------------------------------------------------

// A list this long is easier to type into than to scroll.
const SEARCH_FROM = 8;

/** The register country's company types; empty until (and unless) known. */
export function useCompanyTypes(country: string): string[] {
  const store = useVerificationStore();
  const [types, setTypes] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    setTypes([]);
    void loadCompanyTypes((code) => store.getState().api.businessCompanyTypes(code), country).then((list) => {
      if (!cancelled) setTypes(list);
    });
    return () => {
      cancelled = true;
    };
  }, [country, store]);
  return types;
}

export function CompanyTypeField({
  country,
  value,
  placeholder,
  onChange,
}: {
  /** The company's register country. */
  country: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}): React.ReactElement {
  const t = useText();
  const { colors } = useTheme();
  const types = useCompanyTypes(country);
  const [otherChosen, setOtherChosen] = useState(false);

  // Bare in the field's box (components/UiField.tsx), which carries the label,
  // the pill and the states.
  if (types.length === 0) {
    return <FieldTextInput value={value} onChangeText={onChange} placeholder={placeholder} autoCapitalize="words" />;
  }

  const selection = companyTypeSelection(value, types, otherChosen);
  return (
    <View>
      <UiSelect<string>
        value={selection ?? undefined}
        sheetTitle={t('business.companyInfo.companyType.label')}
        searchable={types.length >= SEARCH_FROM}
        options={[
          ...types.map((type) => ({ value: type, label: type })),
          { value: COMPANY_TYPE_OTHER, label: t('business.companyInfo.companyType.other') },
        ]}
        onChange={(option) => {
          const next = companyTypeAfterPick(option, value, types);
          setOtherChosen(next.other);
          if (next.value !== value) onChange(next.value);
        }}
      />
      {selection === COMPANY_TYPE_OTHER ? (
        // In the same box, under the picker, as on web. A tap on the box still
        // opens the picker; this box is named on its own.
        <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
          <FieldTextInput
            value={value}
            // Typing keeps "Other" chosen, even text that spells a listed type.
            onChangeText={(text) => {
              setOtherChosen(true);
              onChange(text);
            }}
            placeholder={placeholder}
            autoCapitalize="words"
            autoFocus={otherChosen}
            accessibilityLabel={t('business.companyInfo.companyType.label')}
            activatedByBox={false}
          />
        </View>
      ) : null}
    </View>
  );
}
