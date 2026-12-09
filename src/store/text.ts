import { createTextFn } from '../i18n/translate';
import { deviceLanguageTags, resolveLanguage } from '../i18n/language';
import { languagePack } from '../i18n/language-pack';
import type { TextFn } from '../i18n/types';
import type { ResolvedVerificationConfig } from '../types/config';

// ---------------------------------------------------------------------------
// `t()` for words the store writes itself (a refusal's default message, a
// session that would not start, a config the server refused), where no hook
// can reach. The same resolver useText() builds for the screens: the flow's
// language, its translations and the workflow's own words.
// ---------------------------------------------------------------------------

type TextConfig = Pick<ResolvedVerificationConfig, 'texts' | 'language' | 'userData'>;

/** The text function for this config's language. */
export function storeText(config: TextConfig | null | undefined): TextFn {
  const code = resolveLanguage(config?.language, deviceLanguageTags());
  return createTextFn(
    config?.texts,
    code,
    {
      firstName: config?.userData?.firstName,
      lastName: config?.userData?.lastName,
      businessName: config?.userData?.businessName,
    },
    languagePack(code),
  );
}
