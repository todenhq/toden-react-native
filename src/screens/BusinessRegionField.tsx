import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '../components/Icon';
import { UiField } from '../components/UiField';
import { UiSelect } from '../components/UiSelect';
import { UiText } from '../components/Typography';
import { useFlowState, useTheme, useVerificationStore } from '../components/runtime';
import { spacing } from '../config/theme';
import { REGION_NOT_LISTED, federalRegion, regionFieldValue, type BusinessRegion } from '../config/businessRegion';
import { useText } from '../i18n/useText';

// ---------------------------------------------------------------------------
// The registry region, for the countries that file companies per state or
// emirate (the US, India, Canada, the UAE). Shared by the name search and by
// registration-number entry when the workflow offers no search: the register is
// asked ONE region at a time, so the number alone does not name a company
// there. Its last option, "My state or region isn't listed", opens the typed-in
// form, and a federal register in the list is named under the select
// (config/businessRegion.ts), as the field's hint. Mirrors the web SDK's
// components/BusinessRegionField.tsx: the field's box with the pinned-map
// icon, the info button beside the label.
// ---------------------------------------------------------------------------

export type { BusinessRegion };

/** The country's registry regions; empty when it has a single register. */
export function useBusinessRegions(country: string): BusinessRegion[] {
  const store = useVerificationStore();
  const [regions, setRegions] = useState<BusinessRegion[]>([]);
  useEffect(() => {
    let cancelled = false;
    setRegions([]);
    if (!country) return undefined;
    store
      .getState()
      .api.businessRegions(country)
      .then((r) => {
        if (!cancelled) setRegions(r.regions ?? []);
      })
      // An empty list means "do not ask", which is also the safe answer when
      // the catalogue is unreachable: the register says so on its own.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [country, store]);
  return regions;
}

export function BusinessRegionField({
  regions,
  region,
}: {
  regions: BusinessRegion[];
  region: string | null | undefined;
}): React.ReactElement | null {
  const store = useVerificationStore();
  const t = useText();
  const { colors } = useTheme();
  // Why a region at all: most registers are national. No hover on a phone,
  // so the info icon after the label shows the reason under it, and hides it.
  const [hintShown, setHintShown] = useState(false);
  const notListed = useFlowState((s) => s.business.regionNotListed);
  if (regions.length === 0) return null;
  const hint = t('business.search.regionHint');
  const federal = federalRegion(regions);
  const label = t('business.search.regionLabel');
  return (
    <View style={{ marginBottom: 12 }}>
      <UiField
        label={label}
        hint={federal ? t('business.search.regionFederalHint', { name: federal.name }) : null}
        // The label with its info button: the reason a region is asked.
        labelSlot={
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <UiText variant="label" style={{ flexShrink: 1 }} accessibilityElementsHidden importantForAccessibility="no">
                {label}
              </UiText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityHint={hint}
                accessibilityState={{ expanded: hintShown }}
                onPress={() => setHintShown((shown) => !shown)}
                hitSlop={14}
              >
                <Icon name="info" size={16} color={colors.textMuted} />
              </Pressable>
            </View>
            {hintShown ? (
              <UiText variant="bodySmall" color={colors.textMuted} style={{ marginTop: spacing.xs }}>
                {hint}
              </UiText>
            ) : null}
          </View>
        }
      >
        <UiSelect
          value={regionFieldValue({ subdivisionCode: region ?? '', regionNotListed: notListed }) || undefined}
          sheetTitle={t('business.search.regionSheetTitle')}
          searchable
          options={[
            ...regions.map((r) => ({ value: r.code, label: r.name })),
            { value: REGION_NOT_LISTED, label: t('business.search.regionNotListed'), footer: true },
          ]}
          onChange={(value) => store.getState().setBusinessRegion(value)}
        />
      </UiField>
    </View>
  );
}
