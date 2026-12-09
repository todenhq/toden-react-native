import React, { useMemo } from 'react';
import { View } from 'react-native';

import { useFlowState, useVerificationConfig, useVerificationStore } from '../components/runtime';
import { CountryRegionPicker, CountryRow } from '../components/CountryRegionPicker';
import { pinSuggestedRows, regionCountryName } from '../config/regions';
import { countrySelectOptions } from '../store/derive';
import { logChoice } from '../lib/click-log';
import { recordCountryChoice } from '../lib/step-log';
import { useFlowLanguage } from '../i18n/useFlowLanguage';
import { useText } from '../i18n/useText';
import { useIdCountrySuggestions } from './useIdCountrySuggestions';

// ---------------------------------------------------------------------------
// Country selection for multi-region flows (`countries` has more than one).
//
// The pick sets the session's EFFECTIVE country, which every later step reads —
// the ID types on offer, the validators, the endpoints and chip capability all
// follow from it.
//
// Above a handful of countries a flat list stops being a chooser and becomes a
// scroll, so past SEARCH_THRESHOLD this switches to a searchable, region-grouped
// picker. Global Documents can offer ~200 countries.
// ---------------------------------------------------------------------------

/** Above this many offered countries the flat list becomes a searchable,
 * region-grouped picker. Exported because the sheet has to know too: the
 * picker pins its search box and therefore needs a non-scrolling body. */
export const COUNTRY_SEARCH_THRESHOLD = 5;

export function CountrySelectStep(): React.ReactElement {
  const config = useVerificationConfig();
  const store = useVerificationStore();
  const language = useFlowLanguage().code;
  const t = useText();
  // Only an actual PICK counts as selected. `useEffectiveCountry` falls back to
  // the workflow's primary country, which on this screen would render a
  // highlighted row for a choice the user has not made yet. The country the
  // app passed is no longer marked either (user decision 2026-12-08): people
  // took a marked row as answered. It is suggested, with the person's phone
  // country, IP country and device region (useIdCountrySuggestions.ts), on top.
  const selected = useFlowState((s) => s.selectedCountry);

  // Multi-region flows carry `countries`; the KYB applicant leg does not, so
  // it offers the org's GRANTED countries instead — see countrySelectOptions.
  const serverConfig = useFlowState((s) => s.serverConfig);
  const options = useMemo(
    () => countrySelectOptions({ config, serverConfig }),
    [config, serverConfig],
  );

  const suggested = useIdCountrySuggestions(options);

  const pick = (country: string): void => {
    logChoice('country');
    recordCountryChoice(store.getState().selectedCountry, country);
    store.getState().setCountry(country);
    store.getState().nextStep();
  };

  if (options.length > COUNTRY_SEARCH_THRESHOLD) {
    return (
      <CountryRegionPicker
        countries={options}
        selected={selected}
        suggested={suggested}
        onPick={pick}
      />
    );
  }

  // The short list, the suggestions first and tagged, the rest in the flow's order.
  const { pinned, rest } = pinSuggestedRows(options, suggested);
  return (
    <View>
      {[...pinned, ...rest].map((country) => (
        <CountryRow
          key={country}
          code={country}
          name={regionCountryName(country, language)}
          selected={country === selected}
          badge={pinned.includes(country) ? t('selectDocument.country.suggested') : undefined}
          onPress={() => pick(country)}
        />
      ))}
    </View>
  );
}
