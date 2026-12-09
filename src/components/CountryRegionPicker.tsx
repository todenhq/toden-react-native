import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { groupCountriesByRegion, pinSuggestedRows, regionCountryName } from '../config/regions';
import { useTheme } from './runtime';
import { UiText } from './Typography';
import { UiInput } from './UiInput';
import { FlagMark } from './CountryFlag';
import { Icon } from './Icon';
import { GeoBadge } from './GeoBadge';
import { regionLabel, taggedRowLabel, upperIn } from './regionLabel';
import { useFlowLanguage } from '../i18n/useFlowLanguage';
import { useText } from '../i18n/useText';

// ---------------------------------------------------------------------------
// Searchable, region-grouped country picker for the country-select step. Used
// when a workflow offers many countries (Global Documents): a flat 200-country
// list is a scroll, not a chooser, so this adds a pinned search box and
// continent headers over a bounded scroll area. Mirrors the web SDK's
// CountryRegionPicker and Flutter's country_region_picker.dart.
//
// Split from CountrySelectStep (200-line rule); the step keeps the flat list
// and the threshold that decides between the two.
// ---------------------------------------------------------------------------

export function CountryRegionPicker({
  countries,
  selected,
  suggested,
  onPick,
}: {
  countries: string[];
  selected: string | null;
  /**
   * The likely countries for the ID (lib/id-country-suggestions.ts): lifted
   * out of their continents to the very top and tagged "Suggested", so the
   * countries most likely to be the person's are the first thing they see
   * rather than something to scroll for. None is picked for them.
   */
  suggested: readonly string[];
  onPick: (country: string) => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const { code: language } = useFlowLanguage();
  const [query, setQuery] = useState('');

  const { pinned, groups } = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const visible = needle
      ? countries.filter(
          (code) =>
            code.toLowerCase().includes(needle) ||
            regionCountryName(code, language).toLowerCase().includes(needle) ||
            regionCountryName(code).toLowerCase().includes(needle),
        )
      : countries;
    const split = pinSuggestedRows(visible, suggested);
    return { pinned: split.pinned, groups: groupCountriesByRegion(split.rest, language) };
  }, [countries, query, suggested, language]);

  const empty = groups.length === 0 && pinned.length === 0;

  return (
    // The search box stays put and the list owns its own scroll, so a
    // ~240-country flow does not scroll the search field off the top. That
    // relies on the SHEET rendering this step with `fillsViewport` — inside a
    // scroll view the nested list below would take an unbounded height, outgrow
    // the viewport, and drag the search box off the top with it.
    <View style={{ flex: 1 }}>
      <UiInput
        value={query}
        onChangeText={setQuery}
        placeholder={t('selectDocument.country.search')}
        autoCapitalize="none"
        prefix={<Icon name="search" size={18} color={colors.textSecondary} />}
      />
      <View style={{ height: spacing.md }} />

      {empty ? (
        <UiText variant="bodyMedium" style={{ textAlign: 'center', marginTop: spacing.lg }}>
          {t('general.country.noMatchSearch')}
        </UiText>
      ) : (
        // `nestedScrollEnabled` stays: Android refuses to scroll a nested
        // same-direction list without it, and this is still nested on the
        // flat-list path and inside any future scrolling parent.
        <ScrollView
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {pinned.map((code) => (
            <CountryRow
              key={code}
              code={code}
              name={regionCountryName(code, language)}
              selected={code === selected}
              badge={t('selectDocument.country.suggested')}
              onPress={() => onPick(code)}
            />
          ))}
          {groups.map((group) => (
            <View key={group.region}>
              {/* Uppercase, tracked-out section label — Flutter's region
                  header. Lowercase text at the default weight read as another
                  list row rather than a divider. */}
              <UiText
                variant="bodySmall"
                color={colors.textSecondary}
                style={{
                  fontWeight: '700',
                  letterSpacing: 0.6,
                  paddingHorizontal: spacing.xs,
                  paddingVertical: spacing.sm,
                }}
              >
                {upperIn(regionLabel(group.region, t), language)}
              </UiText>
              {group.countries.map((entry) => (
                <CountryRow
                  key={entry.code}
                  code={entry.code}
                  name={entry.name}
                  selected={entry.code === selected}
                  onPress={() => onPick(entry.code)}
                />
              ))}
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

/**
 * One selectable country row, shared by the flat list and the region picker
 * so the two cannot drift apart. `badge` tags the pinned geo row; it is the
 * same control in a second position, differing only by the tag.
 */
export function CountryRow({
  code,
  name,
  selected,
  badge,
  onPress,
}: {
  code: string;
  name: string;
  selected: boolean;
  badge?: string;
  onPress: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const { code: language } = useFlowLanguage();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={taggedRowLabel(name, badge, language, t)}
      // Matches the Flutter SDK's CountryOptionTile exactly: a 40px flag and
      // 16px padding make a 72px row, big enough for a thumb to land on the
      // row it aimed at. The two had drifted once (24px flag / 12px padding
      // here), which is why the same screen looked like a different component
      // on each platform. The spacing and radius scales are identical across
      // the SDKs, so `md` means 16 on both.
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        padding: spacing.md,
        borderRadius: radius.md,
        borderWidth: selected ? 1.5 : 1,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primary50 : colors.background,
        marginBottom: spacing.sm,
      }}
    >
      {/* Ringed in the flag's own colour, as the country lists draw it (2026-12-01). */}
      <FlagMark country={code} size={44} />
      <View style={{ width: spacing.md }} />
      <UiText variant="body" style={{ flex: 1, fontWeight: '500' }}>
        {name}
      </UiText>
      {badge ? <GeoBadge label={badge} /> : null}
      <Icon
        name="chevron-right"
        size={18}
        color={selected ? colors.primary : colors.textSecondary}
      />
    </Pressable>
  );
}
