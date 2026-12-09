import React, { useEffect, useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useMultiIdPlan } from '../lib/use-multi-id-plan';
import type { IdType } from '../types/config';
import {
  useEffectiveCountry,
  useFlowState,
  useVerificationConfig,
  useVerificationStore,
  useTheme,
} from '../components/runtime';
import { UiText } from '../components/Typography';
import { UiPulseLoader } from '../components/UiPulseLoader';
import { Icon, type IconName } from '../components/Icon';
import { countrySelectOptions, idCountryOnStep } from '../store/derive';
import { IdCountryField } from './IdCountryField';
import { useIdCountrySuggestions } from './useIdCountrySuggestions';
import { useIdTypeOptions } from './useIdTypeOptions';
import { logChoice } from '../lib/click-log';
import { recordIdTypeChoice } from '../lib/step-log';
import { tapHaptic } from '../services/haptics';
import { useText } from '../i18n/useText';

// ID-type picker — 1:1 with the web SDK's IdTypeStep and Flutter's
// IdTypeScreen: a list of cards (icon + label) that ADVANCE ON TAP. On the
// combined layout the country row sits above them (IdCountryField).
//
// No Continue button and no radio, matching Flutter and the web SDK. It is a
// single-select list with nothing else on the step to confirm, so Continue only
// restated a decision already made; and country-select already advances on tap,
// so a second list that behaved differently taught users one rule then broke
// it. A mis-tap costs one Back. No radio, then — it would imply a
// select-then-confirm this flow does not have — and no chevron either, as the
// web card has none. Kept as separate cards with big glyphs (user, 2026-12-02,
// after trying one card of rows with chevrons), on the chip intro's soft
// surface; a tap is felt as a haptic.
//
// The advance reads the TAPPED value through the store, never the
// `selectedIdType` bound at render: that closure is a step behind inside the
// handler (and empty on the first selection), which would route a document ID
// to the number-only step. Going through `store.getState()` is what makes the
// write visible to `nextStep()`, since zustand commits synchronously.

const ICON_FOR: Record<string, IconName> = {
  bvn: 'landmark', // Bank Verification Number → bank/landmark
  nin: 'fingerprint',
  vnin: 'fingerprint',
  'nin-phone': 'fingerprint',
  'phone-number': 'smartphone',
  passport: 'passport',
  'drivers-license': 'id-card',
  pvc: 'contact', // Permanent Voter's Card
  'ghana-card': 'id-card',
  voters: 'contact',
  ssnit: 'id-card',
  'national-id': 'id-card',
  cni: 'id-card',
  'residence-card': 'id-card',
};

export function IdTypeStep(): React.ReactElement {
  const { colors } = useTheme();
  const text = useText();
  const config = useVerificationConfig();
  const country = useEffectiveCountry();
  const store = useVerificationStore();
  const serverConfig = useFlowState((s) => s.serverConfig);
  const selectedIdType = useFlowState((s) => s.selectedIdType);
  // The combined layout picks the country here, above the IDs, rather than on
  // a step of its own (lib/id-selection-layout.ts). One rule for this and the
  // header: store/derive.ts idCountryOnStep.
  const countryHere = useFlowState(idCountryOnStep);
  const countryOptions = useMemo(
    () => countrySelectOptions({ config, serverConfig }),
    [config, serverConfig],
  );
  // Multi-ID: this picker is for ONE check of several. It may only offer picks
  // that leave every later check something to offer — the server validates the
  // same rule, so an unsafe pick would be a submission it rejects.
  const plan = useMultiIdPlan();

  // Select AND advance in one tap. Both go through the store so `nextStep`
  // routes off the value just written — a document ID to document-capture, a
  // number-only ID to id-input.
  const pick = (key: IdType): void => {
    // A light tap as the ID is chosen (user, 2026-12-02): the screen changes
    // at once, so the hand feels the choice land.
    tapHaptic();
    logChoice('idType');
    const held = store.getState().selectedIdType;
    recordIdTypeChoice(plan?.index ?? 0, { country, idType: key }, held ? { country, idType: held } : null);
    store.getState().setIdType(key);
    store.getState().nextStep();
  };

  // What this country offers, after every narrowing (screens/useIdTypeOptions.ts).
  const visible = useIdTypeOptions(country, plan);

  // ONE ID to offer (a single-ID flow, or a multi-ID check narrowed to one) is
  // no choice: it is picked and the flow goes straight to its number or
  // capture, so the list is never shown, as the web SDK does (user,
  // 2026-12-02). Arrived at by Back from that screen, it steps on back past
  // itself instead, so it never bounces forward; a later multi-ID check's Back
  // skips it outright (store/multi-id-back.ts backSkipsSoleOptionPicker). Not
  // when the country is picked on this screen: that is still a choice. Not
  // recorded on the journey, as it is no choice.
  const navDirection = useFlowState((s) => s.navDirection);
  const soleOption =
    serverConfig.status === 'ready' && visible.length === 1 && !countryHere ? visible[0]!.key : null;
  useEffect(() => {
    if (!soleOption) return;
    if (navDirection === 'back') {
      store.getState().previousStep();
      return;
    }
    store.getState().setIdType(soleOption);
    store.getState().nextStep();
    // Once per arrival: the direction it arrived in decides.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soleOption, store]);

  const suggestions = useIdCountrySuggestions(countryOptions);
  const countryField = countryHere ? (
    <View style={{ marginBottom: spacing.lg }}>
      <IdCountryField options={countryOptions} suggestions={suggestions} />
    </View>
  ) : null;
  // Nothing is picked for the person (IdCountryField.tsx): until they choose,
  // a line says to go by the ID, not where they live, where the IDs will be.
  const countryPicked = useFlowState((s) => s.selectedCountry != null);

  if (serverConfig.status === 'loading') {
    return (
      <View>
        {countryField}
        <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
          <UiPulseLoader />
        </View>
      </View>
    );
  }

  if (countryHere && !countryPicked) {
    return (
      <View>
        {countryField}
        <UiText variant="bodySmall" color={colors.textSecondary}>
          {text('selectDocument.country.suggestedHint')}
        </UiText>
      </View>
    );
  }

  if (serverConfig.status === 'ready' && visible.length === 0) {
    return (
      <View>
        {countryField}
        <View
          style={{
            padding: spacing.md,
            borderRadius: radius.md,
            backgroundColor: colors.errorBg,
            borderWidth: 1,
            borderColor: `${colors.error}4D`,
          }}
        >
          <UiText variant="bodyMedium" color={colors.error}>
            {text('selectDocument.idType.empty')}
          </UiText>
        </View>
      </View>
    );
  }

  return (
    <View>
      {countryField}
      {visible.map((t) => {
        const selected = selectedIdType === t.key;
        return (
          <Pressable
            key={t.key}
            onPress={() => pick(t.key)}
            accessibilityRole="button"
            accessibilityLabel={t.label}
            accessibilityState={{ selected }}
            style={({ pressed }) => ({
              // The chip intro's soft surface (BackgroundAskParts; user,
              // 2026-12-02): no border or shadow, rounder, the cards apart.
              // The one picked before (arrived at by Back) is tinted and
              // ringed in the brand's colour.
              marginBottom: 12,
              borderRadius: radius.lg,
              backgroundColor: selected || pressed ? `${colors.primary}14` : colors.surfaceSoft,
              borderWidth: 1.5,
              borderColor: selected ? colors.primary : 'transparent',
              padding: spacing.md,
              flexDirection: 'row',
              alignItems: 'center',
              transform: [{ scale: pressed ? 0.98 : 1 }],
            })}
          >
            {/* The glyph alone at its size, in the brand's colour. */}
            <Icon name={ICON_FOR[t.key] ?? 'file-text'} size={40} color={colors.primary} />
            <View style={{ width: spacing.md }} />
            <UiText variant="heading3" style={{ flex: 1 }}>
              {t.label}
            </UiText>
          </Pressable>
        );
      })}
    </View>
  );
}
