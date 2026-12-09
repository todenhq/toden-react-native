import { ENGLISH_TEXTS } from '../i18n/english';
import { describeInMonorepo, readPackageFile } from './helpers/monorepo';

// i18n/sources.json (repo root) is what gets translated. If this SDK's English
// changed without re-extracting, the new wording would never be translated.
// Fix: pnpm i18n:extract (then pnpm i18n:translate and pnpm i18n:generate).

function textsInSources(sdk: string): Record<string, string> {
  const sources = JSON.parse(readPackageFile('../i18n/sources.json')) as Record<string, string[]>;
  const out: Record<string, string> = {};
  for (const [english, keys] of Object.entries(sources)) {
    for (const k of keys) if (k.startsWith(`${sdk}:`)) out[k.slice(sdk.length + 1)] = english;
  }
  return out;
}

describeInMonorepo('translation sources', () => {
  it('hold exactly this SDK’s current English', () => {
    const shown = Object.fromEntries(Object.entries(ENGLISH_TEXTS).filter(([, t]) => t.trim()));
    expect(textsInSources('react-native')).toEqual(shown);
  });
});
