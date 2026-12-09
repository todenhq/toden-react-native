import type { LanguagePack } from '../i18n/language-pack';
import type { SpokenLanguage } from './speech';

/**
 * The flow's language for the liveness voice (speech.ts): the language the
 * screen is shown in, and the English line for each line shown, for when
 * nothing can say it in that language. Null while the screen is in English
 * (no pack: English, or a pack not downloaded yet, which shows English too).
 * A line the pack does not hold (one with a value filled in, or the
 * workflow's own words) is its own English.
 */
export function spokenLanguageOf(flowLanguage: string, pack: LanguagePack | null): SpokenLanguage | null {
  if (!pack) return null;
  const english = new Map<string, string>();
  for (const [source, translated] of Object.entries(pack)) {
    if (!english.has(translated)) english.set(translated, source);
  }
  return { language: flowLanguage, toEnglish: (text) => english.get(text) ?? text };
}
