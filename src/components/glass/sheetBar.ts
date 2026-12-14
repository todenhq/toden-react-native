// ---------------------------------------------------------------------------
// The pinned bar's numbers and rules (sheetChrome.tsx, FloatingSheet.tsx;
// user 2026-12-12). Plain numbers with no React Native import, so the rules
// are testable on their own. Mirrors the web SDK's ui/drawer.tsx and the
// Flutter SDK's sheet_bar.dart.
// ---------------------------------------------------------------------------

/** The compact title's fade and slide. */
export const SHEET_BAR_FADE_MS = 180;
/** How far the compact title rises as it fades in. */
export const SHEET_BAR_SLIDE = 6;

/** Collapsed once the body has scrolled the large title's foot under the bar. */
export function sheetTitleCollapsed(scrollY: number, titleBottom: number | null): boolean {
  return titleBottom !== null && titleBottom > 0 && scrollY >= titleBottom - 0.5;
}

/** The compact title's and the hairline's targets for a state. */
export function sheetBarTargets(collapsed: boolean): { opacity: number; translateY: number } {
  return { opacity: collapsed ? 1 : 0, translateY: collapsed ? 0 : SHEET_BAR_SLIDE };
}
