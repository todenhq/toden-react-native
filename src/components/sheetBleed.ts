import { radius, spacing } from '../config/theme';

// ---------------------------------------------------------------------------
// The grouped card inside a bottom sheet runs to the sheet's edges (user,
// 2026-12-11). The sheet body pads its sides, and the card inset by that
// padding with each row padding itself again left the list narrow. Inside a
// sheet the card now reaches out past the body's padding to the sheet's
// left and right edges, with square sides, and each row pads by the body's
// own padding, so a row's leading tile lines up with the sheet's title.
// Outside a sheet (a card on a screen) the card is as it was.
//
// Plain numbers with no React Native import, so the geometry is testable on
// its own. SheetParts.tsx carries the body's padding to the cards through
// context. Mirrors the Flutter SDK's sheet_parts.dart (SheetBodyInset).
// ---------------------------------------------------------------------------

/** A sheet body's side padding: the same on every sheet. */
export const SHEET_BODY_INSET = spacing.lg;

/** A sheet body's padding: the same on every sheet. */
export const SHEET_BODY = {
  paddingHorizontal: SHEET_BODY_INSET,
  paddingTop: spacing.xs,
  paddingBottom: spacing.lg,
} as const;

/**
 * The grouped card's box. `inset` is the side padding of the sheet body the
 * card sits in, 0 outside a sheet. Inside one the card reaches back over that
 * padding with square sides; outside it keeps the workflow's corner.
 */
export function sheetCardBox(inset: number): { marginHorizontal: number; borderRadius: number } {
  return inset > 0 ? { marginHorizontal: -inset, borderRadius: 0 } : { marginHorizontal: 0, borderRadius: radius.lg };
}

/**
 * A grouped card row's padding: the sheet body's own side padding inside a
 * sheet (the leading tile then sits under the sheet's title), the usual 16
 * outside one. The height is the same either way.
 */
export function sheetRowPadding(inset: number): { paddingHorizontal: number; paddingVertical: number } {
  return { paddingHorizontal: inset > 0 ? inset : spacing.md, paddingVertical: spacing.md };
}
