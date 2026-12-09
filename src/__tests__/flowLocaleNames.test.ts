// Country names arrive with the downloaded language pack (i18n/language-pack.ts):
// this stands in for a French pack already on the device.
jest.mock('../presence/fs', () => ({
  readJsonFile: (name: string) =>
    name === 'toden-i18n-fr.json'
      ? { code: 'fr', version: 'test', texts: {}, regions: { DE: 'Allemagne', AT: 'Autriche' } }
      : {},
  writeJsonFile: () => undefined,
}));

import { dayLabel, monthYearLabel, weekdayInitials, WEEKDAY_INITIALS } from '../lib/calendar';
import { regionLabel, taggedRowLabel, upperIn } from '../components/regionLabel';
import { buildDialCodeItems } from '../components/dialCodeRows';
import { currencyName } from '../config/currencyFlags';
import { createTextFn } from '../i18n/translate';
import { readFileSync } from 'fs';
import { join } from 'path';

// The shared pickers and the calendar in the flow's language: English stays
// exactly as it was, another language reads its own words.

describe('the calendar in the flow language', () => {
  it('keeps the English words byte for byte', () => {
    expect(monthYearLabel(2024, 0)).toBe('January 2024');
    expect(dayLabel(2024, 0, 5)).toBe('5 January 2024');
    expect(weekdayInitials()).toBe(WEEKDAY_INITIALS);
  });

  it('formats another language with Intl, falling back to English where it cannot', () => {
    const french = monthYearLabel(2024, 0, 'fr');
    expect(french.toLowerCase()).toContain('2024');
    expect(weekdayInitials('fr')).toHaveLength(7);
  });
});

describe('the country pickers in the flow language', () => {
  const t = createTextFn(undefined, 'fr', {}, { Africa: 'Afrique', 'Your location': 'Votre position' });

  it('names a region header through its key', () => {
    expect(regionLabel('Africa')).toBe('Africa');
    expect(regionLabel('Africa', t)).toBe('Afrique');
    expect(regionLabel('Nowhere', t)).toBe('Nowhere');
  });

  it('upper-cases by the language’s own rules', () => {
    expect(upperIn('istanbul', 'tr')).toBe('İSTANBUL');
    expect(upperIn('europe')).toBe('EUROPE');
  });

  it('names a tagged row as before in English', () => {
    expect(taggedRowLabel('Nigeria', 'Your location')).toBe('Nigeria, your location');
    expect(taggedRowLabel('Nigeria', undefined)).toBe('Nigeria');
  });

  it('groups the dial-code sheet by names in the language', () => {
    const options = [
      { code: 'DE', name: 'Allemagne' },
      { code: 'AT', name: 'Autriche' },
    ];
    const rows = buildDialCodeItems(options, null, true, null, 'fr');
    const codes = rows.items.flatMap((i) => (i.kind === 'row' ? [i.option.code] : []));
    expect(codes).toEqual(['DE', 'AT']);
  });
});

describe('currency names', () => {
  it('reads through the text function, English by default', () => {
    expect(currencyName('NGN')).toBe('Nigerian Naira');
    const t = createTextFn(undefined, 'fr', {}, { 'Nigerian Naira': 'Naira nigérian' });
    expect(currencyName('ngn', t)).toBe('Naira nigérian');
    expect(currencyName('QQQ', t)).toBeNull();
  });
});

describe('direction-bearing icons', () => {
  it('mirror back and forward glyphs in a right-to-left language', () => {
    const icon = readFileSync(join(__dirname, '../components/Icon.tsx'), 'utf8');
    expect(icon).toMatch(/useFlowLanguage\(\)\.rtl && MIRRORED_IN_RTL\.has\(name\)/);
    for (const name of ['back', 'chevron-left', 'chevron-right', 'arrow-right']) expect(icon).toContain(`'${name}',`);
  });
});
