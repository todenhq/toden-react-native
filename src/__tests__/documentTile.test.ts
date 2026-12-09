import { readFileSync } from 'fs';
import { join } from 'path';

import { CARD_GUIDE_ASPECT, PASSPORT_GUIDE_ASPECT } from '../config/idTypes';
import {
  CARD_CORNER,
  cardCorner,
  cardOutline,
  CARD_EXTRAS,
  MIN_COLUMN_SHARE,
  REVIEW_CHROME,
  reviewCardWidth,
  RING_PARTS,
  ringDashes,
  ringFor,
  ringReach,
  SMALL_RING,
  TAB_EXTRAS,
  THUMB_RING,
  TILE_RING,
  tileRingPath,
} from '../lib/documentTile';

// A captured document drawn as a card (lib/documentTile.ts,
// components/DocumentTile.tsx), as the verification result page draws it.

const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');

describe('the card', () => {
  it('has a real ID card’s corner for its width', () => {
    expect(CARD_CORNER).toBeCloseTo(3.18 / 85.6);
    expect(cardCorner(200, 12)).toBeCloseTo(7.43, 2);
  });

  it('is never rounder than the workflow’s corners', () => {
    expect(cardCorner(600, 12)).toBe(12);
    expect(cardCorner(600, 4)).toBe(4);
    expect(cardCorner(600, 0)).toBe(0);
  });

  it('takes the workflow’s corner when it has none of its own (a page, a photo)', () => {
    expect(cardCorner(40, 8, 'soft')).toBe(8);
  });
});

describe('the ring', () => {
  it('is the selfie window’s gap, a finer line, and four parts', () => {
    expect(RING_PARTS).toBe(4);
    expect(TILE_RING).toEqual({ line: 3, gap: 7, partGap: 10 });
    // The gap is the liveness window ring's own.
    expect(read('screens/liveness/WindowRing.tsx')).toContain('export const RING_GAP = 7;');
    expect(ringReach(TILE_RING)).toBe(10);
  });

  it('gets finer with the picture, never heavier than full size', () => {
    expect(ringFor(48)).toBe(THUMB_RING);
    expect(ringFor(88)).toBe(SMALL_RING);
    expect(ringFor(343)).toBe(TILE_RING);
    for (const r of [THUMB_RING, SMALL_RING]) expect(r.line).toBeLessThanOrEqual(TILE_RING.line);
  });

  it('starts at the middle of the top edge and measures its own length', () => {
    const { d, length } = cardOutline(200, 120, 1.5, 10);
    expect(d.startsWith('M100 1.5 ')).toBe(true);
    expect(d.endsWith('H100')).toBe(true);
    const w = 197;
    const h = 117;
    expect(length).toBeCloseTo(2 * (w - 20) + 2 * (h - 20) + 2 * Math.PI * 10);
  });

  it('never draws a corner bigger than half a side', () => {
    const { length } = cardOutline(20, 20, 0, 50);
    // A circle of the box: radius 10.
    expect(length).toBeCloseTo(2 * Math.PI * 10);
  });

  it('cuts into four equal parts with a gap centred on each side’s middle', () => {
    const { dasharray, dashoffset } = ringDashes(400, 4, 10);
    expect(dasharray).toEqual([90, 10]);
    expect(dashoffset).toBe(-5);
    expect((dasharray[0] + dasharray[1]) * 4).toBe(400);
    // A gap that would swallow its part is no gap.
    expect(ringDashes(20, 4, 10).dasharray).toEqual([5, 0]);
  });

  it('follows the card’s corner, grown by the gap, so the two stay concentric', () => {
    const corner = 12;
    const ring = tileRingPath(363, 236, corner);
    const r = corner + TILE_RING.gap + TILE_RING.line / 2;
    expect(ring.d).toContain(`A${r} ${r} 0 0 1`);
    expect(ring.dasharray[1]).toBe(TILE_RING.partGap);
  });
});

describe('the review’s card', () => {
  const reach = ringReach(TILE_RING);
  const heightOf = (width: number, aspect: number) => (width - reach * 2) / aspect + reach * 2;

  it('is one card the whole width of a phone’s column, the tab above it', () => {
    expect(reviewCardWidth({ columnWidth: 343, viewportHeight: 852, aspect: CARD_GUIDE_ASPECT, tabbed: true })).toBe(343);
    expect(reviewCardWidth({ columnWidth: 343, viewportHeight: 852, aspect: CARD_GUIDE_ASPECT, tabbed: false })).toBe(343);
  });

  it('keeps Continue in view on a short screen, the tab and Retake counted', () => {
    const height = 667; // a 4.7 inch phone
    const w = reviewCardWidth({ columnWidth: 343, viewportHeight: height, aspect: PASSPORT_GUIDE_ASPECT, tabbed: true });
    expect(w).toBeLessThan(343);
    expect(REVIEW_CHROME + CARD_EXTRAS + TAB_EXTRAS + heightOf(w, PASSPORT_GUIDE_ASPECT)).toBeLessThanOrEqual(height + 0.5);
  });

  it('never shrinks below its share of the column', () => {
    const w = reviewCardWidth({ columnWidth: 343, viewportHeight: 420, aspect: CARD_GUIDE_ASPECT, tabbed: true });
    expect(w).toBeCloseTo(343 * MIN_COLUMN_SHARE);
  });

  it('draws a passport page taller, so narrower for the same height', () => {
    const card = reviewCardWidth({ columnWidth: 343, viewportHeight: 667, aspect: CARD_GUIDE_ASPECT, tabbed: true });
    const passport = reviewCardWidth({ columnWidth: 343, viewportHeight: 667, aspect: PASSPORT_GUIDE_ASPECT, tabbed: true });
    expect(passport).toBeLessThan(card);
  });

  it('no longer lays two cards out, stacked or side by side', () => {
    const lib = read('lib/documentTile.ts');
    expect(lib).not.toMatch(/reviewTileLayout|TWO_COLUMN_MIN_WIDTH|SIDE_GAP/);
    const review = read('components/DocumentReview.tsx');
    expect(review).not.toMatch(/columns === 2|sides\.map\(\(side, i\) => \(\s*<DocumentReview/);
  });
});
