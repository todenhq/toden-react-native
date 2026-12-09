import { SUPPORTED_LANGUAGES } from '../i18n/languages.g';
import { isRightToLeft, matchLanguage, resolveLanguage } from '../i18n/language';
import { createTextFn, resolveText } from '../i18n/translate';
import { ENGLISH_TEXTS } from '../i18n/english';

interface LanguageCase {
  requested: string | null;
  device: string[];
  expected: string;
}

// The answers the web and Flutter SDKs are tested against too.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const vectors = require('./language-vectors.json') as { base: string; cases: LanguageCase[] };

describe('flow language', () => {
  it.each(vectors.cases)('resolves %j', ({ requested, device, expected }: LanguageCase) => {
    expect(resolveLanguage(requested, device)).toBe(expected);
  });

  it('matches every supported code to itself, in any case', () => {
    for (const { code } of SUPPORTED_LANGUAGES) {
      expect(matchLanguage(code)).toBe(code);
      expect(matchLanguage(code.toUpperCase())).toBe(code);
    }
  });

  it('knows the right-to-left languages', () => {
    expect(['ar', 'he', 'fa'].every(isRightToLeft)).toBe(true);
    expect(isRightToLeft('en')).toBe(false);
  });

});

describe('text lookup with a language pack', () => {
  const english = ENGLISH_TEXTS['common.continue'] ?? 'Continue';
  const pack = { [english]: 'Continuer' };

  it('shows the SDK default in the language when the workflow set nothing', () => {
    expect(resolveText('common.continue', { language: 'fr', pack })).toBe('Continuer');
  });

  it('prefers the workflow copy in that language over the pack', () => {
    const texts = { fr: { 'common.continue': 'Suivant' } };
    expect(resolveText('common.continue', { texts, language: 'fr', pack })).toBe('Suivant');
  });

  it('prefers the pack over English workflow copy and older fields, so a screen never mixes languages', () => {
    const texts = { en: { 'common.continue': 'Next' } };
    expect(resolveText('common.continue', { texts, language: 'fr', pack, legacy: 'Go on' })).toBe('Continuer');
  });

  it('falls back to the English chain for a text the pack lacks', () => {
    const texts = { en: { 'common.continue': 'Next' } };
    expect(resolveText('common.continue', { texts, language: 'fr', pack: {} })).toBe('Next');
  });

  it('ignores the pack in English, and is bound by createTextFn', () => {
    expect(resolveText('common.continue', { language: 'en', pack })).toBe(english);
    expect(createTextFn(undefined, 'fr', {}, pack)('common.continue')).toBe('Continuer');
  });

  it('reads the fixed texts the resolver read before', () => {
    expect(resolveText('nope.missing')).toBe('nope.missing');
    for (const [key, text] of Object.entries(ENGLISH_TEXTS).slice(0, 50)) {
      expect(resolveText(key)).toBe(text.replace(/[ \t]{2,}/g, ' ').trim());
    }
  });
});
