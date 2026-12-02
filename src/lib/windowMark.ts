// ---------------------------------------------------------------------------
// The Toden mark in the liveness window (user, 2026-12-02): the split-shield T
// fills the window and a little more, as glass, the way the console's sign-in
// page draws it in its own liveness window (kyc-dashboard
// components/auth/auth-portrait.tsx, drawRim). Fainter than the console's,
// because here the person has to see their own face through it.
//
// Mirrors the Web SDK's lib/window-mark.ts and the Flutter SDK's
// screens/liveness_window_mark.dart. One rule in three languages: change a
// number in one and change all three.
// ---------------------------------------------------------------------------

/** The mark on its 100-unit square (the SDK's TodenMark). */
export const WINDOW_MARK = {
  bar: { x: 15, y: 12, width: 70, height: 13, radius: 6.5 },
  left: 'M35 35H47.5V90C39 83 30 74 30 58V40A5 5 0 0 1 35 35Z',
  right: 'M52.5 35H65A5 5 0 0 1 70 40V58C70 74 61 83 52.5 90Z',
} as const;

/** How wide its drawn part is, as a share of its square, and how wide that is drawn, as a share of the window. */
const DRAWN = 0.7;
const FILLS = 1.1;

/** The bar and left half; the right half, lighter, as the mark's own two tones; and the faint edge round both. */
export const WINDOW_MARK_SOLID = 'rgba(255, 255, 255, 0.02)';
export const WINDOW_MARK_LIGHT = 'rgba(255, 255, 255, 0.012)';
export const WINDOW_MARK_EDGE = 'rgba(255, 255, 255, 0.07)';

/** Where the mark's square sits in a window of this size: its top-left corner and side, in px. The window clips it. */
export function windowMarkPlacement(window: { width: number; height: number }): { x: number; y: number; size: number } {
  const size = (window.width * FILLS) / DRAWN;
  return { x: window.width / 2 - size / 2, y: window.height / 2 - size * 0.51, size };
}
