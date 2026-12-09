import type { Region } from '../config/regions';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

// ---------------------------------------------------------------------------
// The words the country pickers draw around their rows: the region headers
// (config/regions.ts groups by an English region id), a pinned row's tag and
// the row's accessible name, in the flow's language.
// ---------------------------------------------------------------------------

const REGION_KEYS: Readonly<Record<Region, string>> = {
  Africa: 'selectDocument.region.africa',
  Europe: 'selectDocument.region.europe',
  Americas: 'selectDocument.region.americas',
  'Middle East': 'selectDocument.region.middleEast',
  'Asia & Pacific': 'selectDocument.region.asiaPacific',
  Other: 'selectDocument.region.other',
};

/** A region header's words; an id outside the map is shown as it is. */
export function regionLabel(region: string, t: TextFn = defaultText): string {
  const key = REGION_KEYS[region as Region];
  return key ? t(key) : region;
}

/** Upper case by the language's own rules (Turkish keeps its dotted İ), plain upper case where the runtime cannot. */
export function upperIn(text: string, language = 'en'): string {
  try {
    return text.toLocaleUpperCase(language);
  } catch {
    return text.toUpperCase();
  }
}

/** Lower case by the language's own rules, plain lower case where the runtime cannot. */
export function lowerIn(text: string, language = 'en'): string {
  try {
    return text.toLocaleLowerCase(language);
  } catch {
    return text.toLowerCase();
  }
}

/** A country row's accessible name: the country, then its tag ("Nigeria, your location"). */
export function taggedRowLabel(name: string, tag: string | undefined, language = 'en', t: TextFn = defaultText): string {
  return tag ? t('general.country.taggedRow', { name, tag: lowerIn(tag, language) }) : name;
}
