import type { SupportedLanguage } from '../i18n/languages.g';

/** The languages whose native name, English name or code contains the query. */
export function filterLanguages(languages: readonly SupportedLanguage[], query: string): SupportedLanguage[] {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return [...languages];
  return languages.filter(
    (l) => l.native.toLocaleLowerCase().includes(q) || l.english.toLowerCase().includes(q) || l.code.toLowerCase().startsWith(q),
  );
}
