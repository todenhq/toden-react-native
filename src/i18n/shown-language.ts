// The language the flow was shown in, sent with the submission so the
// verification's result can say which language the person read
// (`metadata.device.flowLanguage`, user decision 2026-12-08). Mirrors the web
// SDK's i18n/shown-language.ts and the Flutter SDK's shown_language.dart.

import { deviceLanguageTags, FALLBACK_LANGUAGE, resolveLanguage } from './language';
import { languagePack } from './language-pack';

/**
 * The flow's language as the screens showed it at submit: the configured or
 * picked `language` (`auto` reads the device's), matched to a supported one,
 * or English where its translations never arrived (the screens were English).
 */
export function shownLanguage(requested: string | null | undefined): string {
  const code = resolveLanguage(requested, deviceLanguageTags());
  return code !== FALLBACK_LANGUAGE && languagePack(code) ? code : FALLBACK_LANGUAGE;
}
