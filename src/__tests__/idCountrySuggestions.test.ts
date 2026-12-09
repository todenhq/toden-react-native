import { readFileSync } from 'fs';
import { join } from 'path';

import { idCountryPreselect, idCountrySuggestions, localeRegions, phoneCountry } from '../lib/id-country-suggestions';
import { pinSuggestedRows } from '../config/regions';
import { buildDialCodeItems } from '../components/dialCodeRows';
import { describeInMonorepo, sharedVectors } from './helpers/monorepo';

// ─── The shared vectors (sdk-flutter/test/id_country_suggestions_vectors.json)
//
// The ID's country is suggested, never picked for the person (user decision
// 2026-12-08: Nigerians in South Africa kept the South Africa it opened on).
// The web and Flutter mirrors run the same file. The second group pins this
// SDK's screens to the rule.

interface SuggestionVector {
  name: string;
  input: {
    offered: string[];
    appCountry: string | null;
    phoneCountries: (string | null)[];
    geoCountry: string | null;
    localeRegions: (string | null)[];
    primaryCountry: string | null;
  };
  expect: string[];
}
interface PreselectVector {
  name: string;
  input: { offered: string[]; appCountry: string | null; phoneCountries: (string | null)[]; primaryCountry: string | null };
  expect: string | null;
}
interface PhoneVector {
  phone: string | null;
  expect: string | null;
}

const shared = sharedVectors<{ suggestions: SuggestionVector[]; phones: PhoneVector[]; preselect: PreselectVector[] }>(
  'sdk-flutter/test/id_country_suggestions_vectors.json',
  { suggestions: [], phones: [], preselect: [] },
);

describeInMonorepo('idCountrySuggestions (shared vectors, RN mirror)', () => {
  for (const v of shared.suggestions) {
    it(v.name, () => {
      expect(idCountrySuggestions(v.input)).toEqual(v.expect);
    });
  }
  for (const v of shared.preselect) {
    it(`opens on: ${v.name}`, () => {
      expect(idCountryPreselect(v.input)).toBe(v.expect);
    });
  }
  for (const v of shared.phones) {
    it(`reads the country of ${JSON.stringify(v.phone)}`, () => {
      expect(phoneCountry(v.phone)).toBe(v.expect);
    });
  }
});

describe('the device region', () => {
  it('reads regions from locale tags and skips the ones without', () => {
    expect(localeRegions(['en-NG', 'und-ZA', 'fr', 'en_GB'])).toEqual(['NG', 'ZA', 'GB']);
  });
});

describe('the country sheet', () => {
  const options = ['GH', 'KE', 'NG', 'ZA'].map((code) => ({ code, name: code }));
  const order = (items: ReturnType<typeof buildDialCodeItems>['items']) =>
    items.flatMap((i) => (i.kind === 'row' ? [i.option.code] : []));

  it('lists the suggestions first, in their order, then the answer held, then the rest', () => {
    const rows = buildDialCodeItems(options, null, false, 'GH', 'en', ['ZA', 'NG']);
    expect(rows.suggested.map((o) => o.code)).toEqual(['ZA', 'NG']);
    expect(order(rows.items)).toEqual(['ZA', 'NG', 'GH', 'KE']);
  });

  it('does not list a held answer twice when it was suggested', () => {
    const rows = buildDialCodeItems(options, null, false, 'NG', 'en', ['NG']);
    expect(rows.selected).toBeNull();
    expect(order(rows.items)).toEqual(['NG', 'GH', 'KE', 'ZA']);
  });
});

describe('pinning the suggestions in a list', () => {
  it('lifts them out in the order suggested and keeps the rest in theirs', () => {
    expect(pinSuggestedRows(['GH', 'KE', 'NG', 'ZA'], ['ZA', 'NG'])).toEqual({
      pinned: ['ZA', 'NG'],
      rest: ['GH', 'KE'],
    });
  });

  it('does not pin a suggestion the search left out', () => {
    expect(pinSuggestedRows(['NG'], ['ZA', 'NG'])).toEqual({ pinned: ['NG'], rest: [] });
  });
});

describe('nothing is picked for the person', () => {
  const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

  it('the combined ID step opens on the person\'s country or none, its sheet listing the suggestions first', () => {
    const field = read('screens/IdCountryField.tsx');
    // Filled in only from the person (the app's country or their phone).
    expect(field).toMatch(/const preselect = useIdCountryPreselect\(options\);/);
    expect(field).toMatch(/if \(!selected && preselect\) store\.getState\(\)\.setCountryAuto\(preselect\)/);
    expect(field).toMatch(/value=\{selected \?\? null\}/);
    expect(field).toMatch(/suggested=\{suggestions\}/);
    expect(read('components/CountrySummarySelect.tsx')).toMatch(/suggested=\{suggested\}\s*suggestedTag=\{copy\.suggested\}/);
    const step = read('screens/IdTypeStep.tsx');
    expect(step).toMatch(/if \(countryHere && !countryPicked\)[\s\S]*?selectDocument\.country\.suggestedHint/);
  });

  it('the country step marks no row until a pick, the app\'s country included', () => {
    const step = read('screens/CountrySelectStep.tsx');
    expect(step).toMatch(/const selected = useFlowState\(\(s\) => s\.selectedCountry\);/);
    expect(step).not.toMatch(/appCountry/);
    expect(step).toMatch(/useIdCountrySuggestions\(options\)/);
  });

  it('both read the same suggestions', () => {
    expect(read('screens/IdTypeStep.tsx')).toMatch(/useIdCountrySuggestions\(countryOptions\)/);
  });
});
