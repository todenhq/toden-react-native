// The language the flow was shown in, sent with the submission (user decision 2026-12-08).
const held = new Set<string>();
jest.mock('../i18n/language-pack', () => ({ languagePack: (code: string) => (held.has(code) ? { Hello: 'Bonjour' } : null) }));
jest.mock('../i18n/language', () => {
  const actual = jest.requireActual('../i18n/language');
  return { ...actual, deviceLanguageTags: () => ['fr-FR', 'en-GB'] };
});

import { readFileSync } from 'fs';
import { join } from 'path';
import { shownLanguage } from '../i18n/shown-language';

beforeEach(() => held.clear());

describe('the language the flow was shown in', () => {
  it('is the picked or configured language once its translations are in', () => {
    held.add('pt-BR');
    expect(shownLanguage('pt-BR')).toBe('pt-BR');
  });

  it('reads the device for auto', () => {
    held.add('fr');
    expect(shownLanguage('auto')).toBe('fr');
  });

  it('is English where the translations never arrived, because the screens were English', () => {
    expect(shownLanguage('fr')).toBe('en');
    expect(shownLanguage(undefined)).toBe('en');
  });

  it('travels with both submissions in metadata.device', () => {
    for (const file of ['store/submit.ts', 'store/submitApplicant.ts']) {
      expect(readFileSync(join(__dirname, '..', file), 'utf8')).toContain('flowLanguage: shownLanguage(state.config.language)');
    }
  });
});
