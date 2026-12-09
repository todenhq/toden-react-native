// ---------------------------------------------------------------------------
// A captured document shown as the thing it is: a card (user, 2026-12-09).
//
// The photo IS the card: drawn at the document's own shape, filling it, with a
// real ID card's corners for that shape, and the selfie's fine ring round it,
// cut into the same four parts and following the card's corners. The
// verification result page draws documents the same way, so the person sees
// on their phone what the reviewer later sees.
//
// Pure, so the shape, the ring and the review's layout are pinned by tests
// without a screen. components/DocumentTile draws from these.
// ---------------------------------------------------------------------------

/** A real ID card's corner, as a share of its width (ISO/IEC 7810: 3.18 mm on 85.6 mm). */
export const CARD_CORNER = 3.18 / 85.6;

/** The ring round a tile: its line, the clear gap inside it, and the gap between its parts. */
export interface TileRing {
  line: number;
  gap: number;
  partGap: number;
}

/** Four parts, as the selfie's ring: a gap at the middle of every side. */
export const RING_PARTS = 4;

/**
 * The ring round a full-size tile: the liveness window's own gap
 * (screens/liveness/WindowRing RING_GAP, 7) with a finer line than the
 * camera's 6, which reads heavy round a picture at rest. The result page's
 * large selfie ring, in the same numbers.
 */
export const TILE_RING: TileRing = { line: 3, gap: 7, partGap: 10 };

/** The same ring at a small card's size (a page beside its name). */
export const SMALL_RING: TileRing = { line: 2, gap: 3, partGap: 6 };

/** The same ring at thumbnail size (a file row's 48 point picture). */
export const THUMB_RING: TileRing = { line: 1.5, gap: 2, partGap: 4.5 };

/**
 * The ring for a tile [width] points wide, its ring included: heavier in
 * proportion as the picture gets smaller, so it still reads, but never a line
 * heavier than the full size's.
 */
export function ringFor(width: number): TileRing {
  if (width < 72) return THUMB_RING;
  if (width < 160) return SMALL_RING;
  return TILE_RING;
}

/** How far the ring reaches past the card on every side, its line included. */
export function ringReach(ring: TileRing): number {
  return ring.gap + ring.line;
}

/**
 * The card's corner radius at [width]: a real card's, never rounder than the
 * workflow's own corners ([cap], the theme's radius.sm). Square documents with
 * no corners of their own (`soft`) take the cap.
 */
export function cardCorner(width: number, cap: number, rounded: 'card' | 'soft' = 'card'): number {
  if (rounded === 'soft') return Math.max(0, cap);
  return Math.max(0, Math.min(width * CARD_CORNER, cap));
}

/**
 * A rounded rectangle's outline, clockwise from the middle of its top edge,
 * its line centred [inset] inside a [width] by [height] box with corner radius
 * [r], and its length. Starting at the top's middle puts a gap of the dashes
 * below at the middle of every side.
 */
export function cardOutline(width: number, height: number, inset: number, r: number): { d: string; length: number } {
  const x0 = inset;
  const y0 = inset;
  const x1 = width - inset;
  const y1 = height - inset;
  const radius = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
  const cx = width / 2;
  const n = (v: number): string => (Math.round(v * 100) / 100).toString();
  const d =
    `M${n(cx)} ${n(y0)} H${n(x1 - radius)} A${n(radius)} ${n(radius)} 0 0 1 ${n(x1)} ${n(y0 + radius)} ` +
    `V${n(y1 - radius)} A${n(radius)} ${n(radius)} 0 0 1 ${n(x1 - radius)} ${n(y1)} ` +
    `H${n(x0 + radius)} A${n(radius)} ${n(radius)} 0 0 1 ${n(x0)} ${n(y1 - radius)} ` +
    `V${n(y0 + radius)} A${n(radius)} ${n(radius)} 0 0 1 ${n(x0 + radius)} ${n(y0)} H${n(cx)}`;
  const length = 2 * (x1 - x0 - 2 * radius) + 2 * (y1 - y0 - 2 * radius) + 2 * Math.PI * radius;
  return { d, length };
}

/**
 * The dashes that cut an outline of [length] into [parts] equal parts with a
 * gap of [gap] centred on each boundary, the first on the outline's start.
 */
export function ringDashes(length: number, parts: number, gap: number): { dasharray: [number, number]; dashoffset: number } {
  const part = length / Math.max(1, parts);
  const g = gap >= part ? 0 : gap;
  return { dasharray: [part - g, g], dashoffset: -g / 2 };
}

/**
 * The ring round a card of [cardRadius] inside a box of [width] by [height]
 * (the card grown by the ring's reach on every side): its path and dashes.
 * The ring's corner is the card's, grown by the gap, so the two stay concentric.
 */
export function tileRingPath(
  width: number,
  height: number,
  cardRadius: number,
  ring: TileRing = TILE_RING,
): { d: string; dasharray: [number, number]; dashoffset: number } {
  const outline = cardOutline(width, height, ring.line / 2, cardRadius + ring.gap + ring.line / 2);
  return { d: outline.d, ...ringDashes(outline.length, RING_PARTS, ring.partGap) };
}

// ─── The light passing once ──────────────────────────────────────────────────
//
// One soft band of light crosses the card when it first appears, as light
// catches a laminated card. Never with reduced motion.

export const SWEEP_MS = 1100;
export const SWEEP_DELAY_MS = 250;
/** The band's travel, as shares of the card's width, from off the left to off the right. */
export const SWEEP_FROM = -1.1;
export const SWEEP_TO = 1.1;
/** Its opacity over the pass: in over the first fifth, out over the last. */
export const SWEEP_OPACITY = { input: [0, 0.2, 0.8, 1], output: [0, 1, 1, 0] } as const;
/** The band's brightest light, white at this opacity. */
export const SWEEP_PEAK = 0.16;
/** The pass's curve: CSS cubic-bezier(0.45, 0, 0.25, 1). */
export const SWEEP_CURVE = [0.45, 0, 0.25, 1] as const;

// ─── The review's card ───────────────────────────────────────────────────────
//
// The review shows ONE card, the full width of the column, with a Front /
// Back tab above it when the document has two sides (user, 2026-12-09: "keep
// one and add the tab"); the tab turns the card over. Two cards stacked, or
// side by side, gave each side less room and asked the eye to compare two
// pictures it only needs to check one at a time. The card is as wide as the
// column allows while it, its tab, its Retake and Continue still fit on the
// screen (people missed a Continue that had to be scrolled to).

/**
 * What the review's screen spends on everything but the card: the sheet's
 * header and the step's title, the "Both sides captured" line, the hint under
 * the card, Continue and the insets round them. An estimate (the review sits
 * in a scrolling sheet whose own height it cannot measure without the card in
 * it); a little generous, so Continue stays in view.
 */
export const REVIEW_CHROME = 380;
/** The card's Retake below it, and a one-sided card's gap above. */
export const CARD_EXTRAS = 64;
/** The Front / Back tab above a two-sided card, and its gap. */
export const TAB_EXTRAS = 52;
/** The card never shrinks below this share of the column, however short the screen. */
export const MIN_COLUMN_SHARE = 0.55;

/**
 * The review card's width, its ring included, in a column [columnWidth] wide
 * on a screen [viewportHeight] tall, for a document of [aspect] (width over
 * height). [tabbed]: two sides, so the tab stands above it. [reach] is the
 * ring's, added round the card.
 */
export function reviewCardWidth(input: {
  columnWidth: number;
  viewportHeight: number;
  aspect: number;
  tabbed: boolean;
  reach?: number;
}): number {
  const { columnWidth, viewportHeight, aspect, tabbed } = input;
  const reach = input.reach ?? ringReach(TILE_RING);
  const width = Math.max(0, columnWidth);
  // The height the card may take, and the width that gives a card of that height.
  const budget = viewportHeight - REVIEW_CHROME - CARD_EXTRAS - (tabbed ? TAB_EXTRAS : 0);
  const fromHeight = Math.max(0, budget - reach * 2) * Math.max(aspect, 0) + reach * 2;
  return Math.min(width, Math.max(fromHeight, width * MIN_COLUMN_SHARE));
}
