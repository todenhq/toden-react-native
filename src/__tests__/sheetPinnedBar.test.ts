import { readFileSync } from 'fs';
import { join } from 'path';

import { SHEET_BAR_FADE_MS, SHEET_BAR_SLIDE, sheetBarTargets, sheetTitleCollapsed } from '../components/glass/sheetBar';

// The universal sheet header (all SDKs, user 2026-12-12): the iOS large-title
// sheet. FloatingSheet pins a slim bar with the handle and the close; the
// hero, the large title and its line scroll in the body under it; once the
// title has gone under the bar a compact title fades into the bar and a
// hairline shows.

const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');
const sheet = read('components/glass/FloatingSheet.tsx');
const chrome = read('components/glass/sheetChrome.tsx');

describe('the close button stays in the pinned bar', () => {
  it('is drawn in the bar, before and outside the scrolling body', () => {
    const bar = sheet.indexOf('testID="sheet-bar"');
    const close = sheet.indexOf('icon="close"', bar);
    const body = sheet.indexOf('<SheetScrollView');
    expect(bar).toBeGreaterThan(-1);
    expect(close).toBeGreaterThan(bar);
    expect(body).toBeGreaterThan(close);
    // The drag lives on the bar, not the body.
    expect(sheet).toMatch(/\{\.\.\.pan\.panHandlers\}\s*testID="sheet-bar"/);
  });

  it('wraps every sheet body in the one scroll view under the bar, by default', () => {
    expect(sheet).toContain('scroll = !classicHeader,');
    expect(chrome).toContain('<ScrollView');
    expect(chrome).toContain('<View ref={chrome?.contentRef} collapsable={false}>');
  });

  it.each(['screens/PoaAcceptedSheet.tsx', 'screens/KeyPersonSheet.tsx', 'screens/address/DetailsSheet.tsx', 'components/TestDataPicker.tsx'])(
    '%s scrolls its own body in the sheet scroll view, its footer kept at the foot',
    (rel) => {
      const source = read(rel);
      expect(source).toContain('scroll={false}');
      expect(source).toContain('<SheetScrollView');
      expect(source).not.toMatch(/<ScrollView\b/);
    },
  );

  it('draws a titled sheet’s large title inside the scroll view, so it scrolls', () => {
    expect(chrome).toContain('chrome.renderLargeTitle(chrome.largeTitle, titleInset)');
  });
});

describe('the compact title', () => {
  it('is hidden at the top and shown once the large title is under the bar', () => {
    expect(sheetTitleCollapsed(0, 140)).toBe(false);
    expect(sheetTitleCollapsed(139, 140)).toBe(false);
    expect(sheetTitleCollapsed(140, 140)).toBe(true);
    expect(sheetTitleCollapsed(400, 140)).toBe(true);
    // No large title: never collapsed.
    expect(sheetTitleCollapsed(400, null)).toBe(false);
    expect(sheetBarTargets(false)).toEqual({ opacity: 0, translateY: SHEET_BAR_SLIDE });
    expect(sheetBarTargets(true)).toEqual({ opacity: 1, translateY: 0 });
  });

  it('fades and slides in about 180ms', () => {
    expect(SHEET_BAR_FADE_MS).toBe(180);
    expect(sheet).toContain('duration: SHEET_BAR_FADE_MS');
    expect(sheet).toMatch(/testID="sheet-compact-title"[\s\S]*?opacity: collapseAnim\.current/);
    expect(sheet).toMatch(/translateY: collapseAnim\.current\.interpolate/);
  });

  it('is hidden from screen readers, so the title is not read twice', () => {
    const block = sheet.slice(sheet.lastIndexOf('<Animated.View', sheet.indexOf('testID="sheet-compact-title"')), sheet.indexOf('testID="sheet-compact-title"'));
    expect(block).toContain('accessibilityElementsHidden');
    expect(block).toContain('importantForAccessibility="no-hide-descendants"');
  });

  it('learns the large title from SheetIntro, SheetTitle and the titled header', () => {
    expect(read('components/SheetParts.tsx')).toContain('const titleMeasure = useSheetTitle(title);');
    expect(read('components/SheetParts.tsx')).toContain('export function SheetTitle(');
    expect(sheet).toContain('const measure = useSheetTitle(title.title);');
    for (const rel of ['components/MediaSourceSheet.tsx', 'components/SampleDocumentAction.tsx', 'components/TestResultSheet.tsx', 'screens/document/WrongCountrySheet.tsx']) {
      expect(read(rel)).toContain('<SheetTitle title=');
    }
  });
});

describe('the hairline', () => {
  it('shows only when collapsed', () => {
    expect(sheet).toMatch(/testID="sheet-hairline"[\s\S]*?opacity: collapseAnim\.current/);
    expect(sheetBarTargets(false).opacity).toBe(0);
    expect(sheetBarTargets(true).opacity).toBe(1);
  });
});

describe('the language sheet', () => {
  const picker = read('components/LanguagePicker.tsx');

  it('opens with the house hero: the globe in its rings and the large title', () => {
    expect(picker).toContain(`<SheetIntro icon="globe" title={t('welcome.language.title')} />`);
    expect(picker).not.toContain('classicHeader');
  });

  it('scrolls the hero, the search and the list in one list, feeding the pinned bar', () => {
    expect(picker).toContain('scroll={false}');
    expect(picker).toContain('onScroll={chrome?.onScroll}');
    expect(picker).toContain('ListHeaderComponent={');
  });

  it('pins the search under the bar once it reaches the top', () => {
    expect(picker).toContain('stickyHeaderIndices={[1]}');
    expect(picker).toMatch(/const data: LanguageItem\[\] = \[SEARCH, /);
  });

  it('pads the title and the search 24 from the edge', () => {
    expect(picker).toMatch(/<View style=\{\{ paddingHorizontal: spacing\.lg, paddingTop: spacing\.xs, paddingBottom: spacing\.md \}\}>\s*<SheetIntro/);
    expect(picker).toMatch(/\/\/ 24 in, as the title above it\.\s*paddingHorizontal: spacing\.lg,/);
  });
});

describe('reduced motion', () => {
  it('swaps the compact title and the hairline at once', () => {
    expect(sheet).toMatch(/if \(reduceMotion\) \{\s*collapseAnim\.current\.setValue\(opacity\);\s*return;/);
  });
});
