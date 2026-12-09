import { filterLanguages } from '../components/languageFilter';
import { SUPPORTED_LANGUAGES } from '../i18n/languages.g';
import { mergeWorkflowConfig } from '../config/workflowMerge';

describe('the welcome screen language picker', () => {
  it('lists every supported language with no query', () => {
    expect(filterLanguages(SUPPORTED_LANGUAGES, '  ')).toHaveLength(SUPPORTED_LANGUAGES.length);
  });

  it('finds a language by its own name, its English name or its code', () => {
    expect(filterLanguages(SUPPORTED_LANGUAGES, 'français').map((l) => l.code)).toEqual(['fr']);
    expect(filterLanguages(SUPPORTED_LANGUAGES, 'arabic').map((l) => l.code)).toEqual(['ar']);
    expect(filterLanguages(SUPPORTED_LANGUAGES, 'pt-b').map((l) => l.code)).toEqual(['pt-BR']);
    expect(filterLanguages(SUPPORTED_LANGUAGES, 'klingon')).toEqual([]);
  });

  it('is offered by the workflow unless the app says otherwise', () => {
    expect(mergeWorkflowConfig({ languageSelector: true }, {} as Record<string, unknown>)['languageSelector']).toBe(true);
    expect(mergeWorkflowConfig({ languageSelector: true }, { languageSelector: false } as Record<string, unknown>)['languageSelector']).toBe(false);
  });
});
