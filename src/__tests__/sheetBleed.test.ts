import { readFileSync } from 'fs';
import { join } from 'path';

import { radius, spacing } from '../config/theme';
import { SHEET_BODY, SHEET_BODY_INSET, sheetCardBox, sheetRowPadding } from '../components/sheetBleed';

// The grouped card inside a bottom sheet runs to the sheet's edges (user,
// 2026-12-11): the sheet body's padding is no longer applied twice. Mirrors
// the Flutter SDK's test/sheet_bleed_test.dart.

const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');

/** Where a card and its row's leading tile land across a sheet `sheetWidth` wide. */
function layout(sheetWidth: number, bodyPadding: number, inset: number) {
  const card = sheetCardBox(inset);
  const cardLeft = bodyPadding + card.marginHorizontal;
  const cardWidth = sheetWidth - 2 * bodyPadding - 2 * card.marginHorizontal;
  const tileLeft = cardLeft + sheetRowPadding(inset).paddingHorizontal;
  return { cardLeft, cardWidth, tileLeft, corner: card.borderRadius };
}

describe('the grouped card in a sheet', () => {
  it('spans the sheet from edge to edge, with square sides', () => {
    const sheet = layout(374, SHEET_BODY.paddingHorizontal, SHEET_BODY_INSET);
    expect(sheet.cardLeft).toBe(0);
    expect(sheet.cardWidth).toBe(374);
    expect(sheet.corner).toBe(0);
  });

  it("puts each row's leading tile at the body's padding, under the sheet's title", () => {
    expect(layout(374, SHEET_BODY.paddingHorizontal, SHEET_BODY_INSET).tileLeft).toBe(SHEET_BODY.paddingHorizontal);
    expect(SHEET_BODY_INSET).toBe(24);
  });

  it("keeps the rows' height", () => {
    expect(sheetRowPadding(SHEET_BODY_INSET).paddingVertical).toBe(spacing.md);
    expect(sheetRowPadding(0).paddingVertical).toBe(spacing.md);
  });

  it('is unchanged outside a sheet', () => {
    const screen = layout(390, 24, 0);
    expect(screen.cardLeft).toBe(24);
    expect(screen.cardWidth).toBe(390 - 48);
    expect(screen.corner).toBe(radius.lg);
    expect(sheetRowPadding(0).paddingHorizontal).toBe(spacing.md);
  });

  it('reads the inset from the sheet body in the shared pieces', () => {
    const parts = read('components/SheetParts.tsx');
    expect(parts).toContain('...sheetCardBox(inset)');
    expect(parts).toContain('...sheetRowPadding(inset)');
    expect(parts).toMatch(/export function SheetBody\(/);
  });

  // Every sheet with a grouped card tells it the body's padding, by its
  // SheetBody or, for a scroll view that pads its own content, a SheetInset.
  it.each([
    'components/viewfinder/CameraChooser.tsx',
    'components/MediaSourceSheet.tsx',
    'components/SampleDocumentAction.tsx',
    'screens/PoaAcceptedSheet.tsx',
    'screens/address/SavedAddressSheet.tsx',
    'screens/address/SaveAddressSheet.tsx',
  ])('%s gives its card the body padding', (rel) => {
    const source = read(rel);
    expect(source).toMatch(/<SheetBody>|<SheetInset>/);
    expect(source).not.toContain('style={SHEET_BODY}');
  });

  it("draws the saved addresses with the sheet's bleed", () => {
    const parts = read('screens/address/AddressBookParts.tsx');
    expect(parts).toContain('...sheetCardBox(inset)');
    expect(parts).toContain('...sheetRowPadding(inset)');
  });

  it('leaves a card on a screen alone', () => {
    expect(read('screens/BusinessNotListed.tsx')).not.toMatch(/SheetBody|SheetInset/);
  });
});
