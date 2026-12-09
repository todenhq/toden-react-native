import { readFileSync } from 'fs';
import { join } from 'path';

// Country names arrive with the downloaded language pack (i18n/language-pack.ts):
// this stands in for a French pack already on the device.
jest.mock('../presence/fs', () => ({
  readJsonFile: (name: string) =>
    name === 'toden-i18n-fr.json'
      ? { code: 'fr', version: 'test', texts: {}, regions: { DE: 'Allemagne', AT: 'Autriche', ES: 'Espagne' } }
      : {},
  writeJsonFile: () => undefined,
}));

import { groupCountriesByRegion, regionCountryName } from '../config/regions';

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

// ─── Country names in the flow's language ────────────────────────────────────

describe('country names by language', () => {
  it('keeps the English names when no language is given', () => {
    expect(regionCountryName('DE')).toBe('Germany');
    expect(regionCountryName('de', 'en')).toBe('Germany');
  });

  it('names a country in the flow language, and falls back to English for one it does not know', () => {
    expect(regionCountryName('DE', 'fr')).toBe('Allemagne');
    expect(regionCountryName('NG', 'xx')).toBe('Nigeria');
    expect(regionCountryName('QQ', 'fr')).toBe('QQ');
  });

  it('groups and sorts by the names in the language', () => {
    const europe = groupCountriesByRegion(['DE', 'AT', 'ES'], 'fr').find((g) => g.region === 'Europe');
    expect(europe?.countries.map((c) => c.name)).toEqual(['Allemagne', 'Autriche', 'Espagne']);
  });
});

// ─── The flow's writing direction ────────────────────────────────────────────
//
// Set on the flow's own roots (each native window it opens starts a new
// layout root), never through I18nManager, which belongs to the host app.

describe('the flow is laid out in its language’s direction', () => {
  it('wraps both modal mounts in the language root', () => {
    expect(read('Verification.tsx').match(/<FlowLanguageRoot language=\{/g)?.length).toBe(2);
  });

  // A language picked in the header is stored in the flow's config, below the
  // root: Arabic chosen there translated the screens but left them laid out
  // from the left (2026-12-08), so the flow is wrapped again inside the runtime.
  it('follows a language picked in the header, inside the runtime provider', () => {
    const source = read('Verification.tsx');
    const inside = source.match(/<VerificationRuntimeProvider[^>]*>\s*(?:\{\/\*[\s\S]*?\*\/\}\s*)?<FlowDirection>\s*<VerificationFlow\b/g);
    expect(inside?.length).toBe(2);
  });

  it('wraps every other native window the flow opens', () => {
    for (const rel of [
      'components/glass/FloatingSheet.tsx',
      'components/DocumentCropper.tsx',
      'components/DocumentViewer.tsx',
      'components/PhotoCamera.tsx',
      'screens/document/CameraPhase.tsx',
    ]) {
      expect(read(rel)).toMatch(/<FlowDirection\b/);
    }
  });

  // The blurred camera behind liveness has no reading direction, and Android's
  // native blur crashed the app under a right-to-left flow (2026-12-08).
  it('keeps the liveness camera backdrop left to right', () => {
    const backdrop = read('screens/liveness/Backdrop.tsx');
    expect(backdrop).toContain("const BACKDROP_DIRECTION = { direction: 'ltr' } as const;");
    expect(backdrop).toContain('style={[StyleAbsFill, BACKDROP_DIRECTION]}');
  });

  it('sets the direction as a style and never forces the app’s', () => {
    const root = read('i18n/FlowLanguageRoot.tsx');
    expect(root).toContain("return useFlowLanguage().rtl ? 'rtl' : 'ltr';");
    expect(root).toContain('{ flex: 1, direction }');
    const all = ['Verification.tsx', 'i18n/FlowLanguageRoot.tsx', 'components/VerificationFlow.tsx'].map(read).join('\n');
    expect(all).not.toMatch(/forceRTL|allowRTL/);
  });
});

// ─── The voice and the screen's language ─────────────────────────────────────

describe('the spoken line', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { spokenLanguageOf } = require('../liveness/voiceText') as typeof import('../liveness/voiceText');
  const pack = { 'Hold still': 'Ne bougez plus' };

  it('knows the English of a translated line, for when nothing can say it in the flow language', () => {
    expect(spokenLanguageOf('fr', pack)?.toEnglish('Ne bougez plus')).toBe('Hold still');
    expect(spokenLanguageOf('fr', pack)?.language).toBe('fr');
  });

  it('leaves a line the pack lacks as shown, and has nothing to say while the screen is English', () => {
    expect(spokenLanguageOf('fr', pack)?.toEnglish('Bonjour Ada')).toBe('Bonjour Ada');
    expect(spokenLanguageOf('fr', null)).toBeNull();
  });
});
