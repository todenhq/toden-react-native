import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import { ADDRESS_BOOK_TEXTS } from '../i18n/address-book';
import { BUSINESS_VARIANT_TEXTS } from '../i18n/business-variants';
import { CUSTOMISABLE_KEYS } from '../i18n/customisable';
import { ENGLISH_TEXTS } from '../i18n/english';
import { FIXED_TEXT_GROUPS, FIXED_TEXTS } from '../i18n/fixed';
import { STEP_TEXTS } from '../i18n/step-texts';
import { defaultText } from '../i18n/translate';

// ─── The fixed texts (i18n/fixed/*.ts) ───────────────────────────────────────
//
// Every text a person sees that a workflow cannot change, moved out of the
// screens so it is translated. Each key lives in one place, is never one of
// the customisable keys, and is read by a screen as a literal (so a search for
// the key finds where it is shown).

const SRC = join(__dirname, '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return name === '__tests__' || name === 'i18n' ? [] : sourceFiles(path);
    }
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('fixed texts', () => {
  it('a key in two areas has one wording', () => {
    const seen = new Map<string, string>();
    const clash: string[] = [];
    for (const [area, texts] of Object.entries(FIXED_TEXT_GROUPS)) {
      for (const [key, text] of Object.entries(texts)) {
        const before = seen.get(key);
        if (before !== undefined && before !== text) clash.push(`${key} (${area})`);
        seen.set(key, text);
      }
    }
    expect(clash).toEqual([]);
  });

  it('no key is customisable or already in another text list', () => {
    const elsewhere = { ...STEP_TEXTS, ...ADDRESS_BOOK_TEXTS, ...BUSINESS_VARIANT_TEXTS };
    const clash = Object.keys(FIXED_TEXTS).filter((key) => CUSTOMISABLE_KEYS.has(key) || key in elsewhere);
    expect(clash).toEqual([]);
  });

  it('every text is written, carries no em dash and reads through the resolver', () => {
    const bad = Object.entries(FIXED_TEXTS).filter(([, text]) => !text.trim() || text.includes('—'));
    expect(bad).toEqual([]);
    for (const [key, text] of Object.entries(FIXED_TEXTS)) {
      expect(ENGLISH_TEXTS[key]).toBe(text);
    }
  });

  it('a text without placeholders reads back as written', () => {
    const changed = Object.entries(FIXED_TEXTS)
      .filter(([, text]) => !/\{[a-zA-Z]/.test(text))
      .filter(([key, text]) => defaultText(key) !== text.replace(/[ \t]{2,}/g, ' ').trim());
    expect(changed).toEqual([]);
  });

  it('every key is read by a screen as a literal', () => {
    const source = sourceFiles(SRC)
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n');
    const unread = Object.keys(FIXED_TEXTS).filter(
      (key) => !source.includes(`'${key}'`) && !source.includes(`"${key}"`),
    );
    expect(unread).toEqual([]);
  });

  it('a translated text is read from the language pack', () => {
    const [key, text] = Object.entries(FIXED_TEXTS).find(([, t]) => !/\{/.test(t)) ?? [];
    if (!key || !text) return;
    const { createTextFn } = jest.requireActual<typeof import('../i18n/translate')>('../i18n/translate');
    const t = createTextFn(undefined, 'fr', {}, { [text]: `FR ${text}` });
    expect(t(key)).toBe(`FR ${text}`);
  });
});
