import React, { useEffect } from 'react';

import { CountrySummarySelect } from '../components/CountrySummarySelect';
import { useFlowState, useVerificationStore } from '../components/runtime';
import { useText } from '../i18n/useText';
import { logChoice } from '../lib/click-log';
import { recordCountryChoice } from '../lib/step-log';
import type { VerificationStore } from '../store/verificationStore';
import { useIdCountryPreselect } from './useIdCountrySuggestions';

// ---------------------------------------------------------------------------
// The country that issued the ID, at the top of the ID-type step: the
// `combined` layout (lib/id-selection-layout.ts), in the summary row the
// Proof of Address step uses. Changing it swaps the ID list beneath, as the
// country step would have. Mirrors the web SDK's steps/IdCountryField.tsx.
//
// It used to open on the app's country, else the visitor's IP country, and
// people took that as answered: Nigerians in South Africa verified against
// South Africa. Now (user decisions 2026-12-08) it opens on a country only when
// the PERSON names it: the app's country, else their phone's
// (useIdCountryPreselect). The IP and the device region never fill it in; with
// only those it opens empty. Either way the likely countries
// (useIdCountrySuggestions.ts) are listed first in its sheet, each tagged
// "Suggested", the row itself looking as it always did. The opening pick is
// marked automatic and is not recorded as the applicant's choice.
// ---------------------------------------------------------------------------

/** A country the applicant chose for the ID, from the row or a suggestion. */
export function pickIdCountry(store: VerificationStore, code: string): void {
  if (code === store.getState().selectedCountry) return;
  logChoice('country');
  recordCountryChoice(store.getState().selectedCountry, code);
  store.getState().setCountry(code);
}

export function IdCountryField({
  options,
  suggestions,
}: {
  options: string[];
  /** The likely countries (useIdCountrySuggestions), listed first in the sheet. */
  suggestions: readonly string[];
}): React.ReactElement {
  const store = useVerificationStore();
  const t = useText();
  const selected = useFlowState((s) => s.selectedCountry);
  const preselect = useIdCountryPreselect(options);

  useEffect(() => {
    if (!selected && preselect) store.getState().setCountryAuto(preselect);
  }, [selected, preselect, store]);

  return (
    <CountrySummarySelect
      countries={options}
      value={selected ?? null}
      label={t('selectDocument.country.label')}
      suggested={suggestions}
      onPick={(code) => pickIdCountry(store, code)}
      copy={{
        placeholder: t('selectDocument.country.placeholder'),
        change: t('selectDocument.country.change'),
        choose: t('selectDocument.country.choose'),
        search: t('selectDocument.country.search'),
        noMatches: t('selectDocument.country.noResults'),
        selected: t('selectDocument.country.selected'),
        yourLocation: t('selectDocument.country.yourLocation'),
        suggested: t('selectDocument.country.suggested'),
      }}
    />
  );
}
