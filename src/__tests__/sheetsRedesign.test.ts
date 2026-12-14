import { readFileSync } from 'fs';
import { join } from 'path';

// Every bottom sheet drawn as the chip intro is (user, 2026-12-02), from the
// shared pieces in components/SheetParts.tsx.

const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');

describe('the bottom sheets', () => {
  it('give a titled sheet the larger heading and its line in the softer text', () => {
    const shell = read('components/glass/FloatingSheet.tsx');
    // Drawn at the top of the scrolling body (the pinned bar, 2026-12-12).
    expect(shell).toMatch(/<UiText variant="heading2" accessibilityRole="header" \{\.\.\.measure\}>\s*\{title\.title\}/);
  });

  it.each([
    ['components/MediaSourceSheet.tsx', '<SheetCard>'],
    ['components/LeaveConfirmSheet.tsx', '<SheetIntro'],
    ['screens/KeepLinksSheet.tsx', '<SheetNote'],
    ['screens/PoaAcceptedSheet.tsx', '<SheetCard'],
    ['screens/address/AddressBookParts.tsx', '<SheetIntro'],
  ])('%s is drawn from the shared pieces', (rel, piece) => {
    expect(read(rel)).toContain(piece);
  });

  it('labels the address form sections in sentence case, not capitals', () => {
    expect(read('screens/address/DetailsSheetFields.tsx')).not.toContain("textTransform: 'uppercase'");
  });

  // The selects keep their own style, search and header included (user, 2026-12-02).
  it('leaves the selects as they were', () => {
    for (const rel of ['components/UiSelect.tsx', 'components/DialCodePicker.tsx']) {
      expect(read(rel)).not.toContain('SheetParts');
      expect(read(rel)).toContain('classicHeader');
    }
    expect(read('components/DialCodePicker.tsx')).not.toContain('borderRadius: radius.lg');
  });

  // The select drawn as the country picker (user, 2026-12-02).
  it("draws the select's search and options as the country picker's", () => {
    const select = read('components/UiSelect.tsx');
    expect(select).toContain('minHeight: 56,');
    expect(select).toContain('backgroundColor: isSelected || pressed ? colors.backgroundSecondary');
    expect(select).toContain('borderBottomWidth: StyleSheet.hairlineWidth');
    expect(select).not.toContain('name="check"');
  });

  it('draws the media sources without a chevron', () => {
    expect(read('components/MediaSourceSheet.tsx')).not.toContain('chevron-right');
  });
});

// No corner rounder than the workflow's own (user, 2026-12-02); circles and
// the sheets' own corners excepted.
describe('the corner scale', () => {
  it('stops the larger rungs at the workflow radius, leaving circles alone', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { applyRadiusScale, radius } = require('../config/theme') as typeof import('../config/theme');
    applyRadiusScale(6);
    expect(radius.sm).toBe(6);
    expect([radius.md, radius.lg, radius.xl]).toEqual([6, 6, 6]);
    expect(radius.xs).toBeLessThan(6);
    expect(radius.full).toBe(999);
    applyRadiusScale(undefined);
    expect([radius.sm, radius.md, radius.lg, radius.xl]).toEqual([12, 12, 12, 12]);
  });

  it("keeps the sheet's own corner on the display's curve", () => {
    expect(read('components/glass/FloatingSheet.tsx')).toContain('const SHEET_RADIUS = screenRadius > 0');
  });
});

// The soft cards show on a white page (user, 2026-12-02).
describe('the soft card colour', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { resolveColors, softSurface } = require('../config/theme') as typeof import('../config/theme');

  it('is a shade darker than the secondary surface on a light theme, and that surface on a dark one', () => {
    const light = resolveColors('light');
    expect(light.surfaceSoft).not.toBe(light.backgroundSecondary);
    expect(parseInt(light.surfaceSoft.slice(1, 3), 16)).toBeLessThan(parseInt(light.backgroundSecondary.slice(1, 3), 16));
    const dark = resolveColors('dark');
    expect(dark.surfaceSoft).toBe(dark.backgroundSecondary);
  });

  it("follows an org's own surface, and keeps one that is not hex", () => {
    expect(resolveColors('light', { surfaceColor: '#F4F3FA' }).surfaceSoft).not.toBe('#F4F3FA');
    expect(softSurface('light', { backgroundSecondary: 'rgb(1,2,3)', primary: '#5645F5' })).toBe('rgb(1,2,3)');
  });

  // A darker shade of the flow's colour, never a grey (user, 2026-12-02).
  it("leans toward the brand colour, not toward grey", () => {
    const shade = softSurface('light', { backgroundSecondary: '#F3F5F9', primary: '#5645F5' });
    const channel = (i: number): number => parseInt(shade.slice(i, i + 2), 16);
    const [r, g, b] = [channel(1), channel(3), channel(5)];
    // Blue-violet brand: blue stays highest and green drops the most.
    expect(b).toBeGreaterThan(r);
    expect(b).toBeGreaterThan(g);
  });
});
