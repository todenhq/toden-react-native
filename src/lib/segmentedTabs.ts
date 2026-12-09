// ---------------------------------------------------------------------------
// The Front / Back tab's geometry (components/SegmentedTabs.tsx): one value,
// the selected segment's index, drives both the pill sliding under the
// segments and the labels' colours cross-fading, on the native driver.
//
// The segments are all as wide as the widest label (and never narrower than
// a comfortable target), so the pill only ever moves, never stretches: a
// change of width would not run on the native driver.
//
// Pure, so the pill's place is pinned by tests (__tests__/segmentedTabs.test.ts).
// ---------------------------------------------------------------------------

/** No segment narrower than this. */
export const TAB_MIN_SEGMENT = 88;
/** The pill's slide (user, 2026-12-09: "a smooth animation between the front/back tab"). */
export const TAB_SLIDE_MS = 280;
/** A strong ease-out: quick to answer the tap, soft as it lands. */
export const TAB_SLIDE_CURVE = [0.23, 1, 0.32, 1] as const;

/** Each segment's width: the widest label's, whole points, at least the minimum. */
export function tabSegmentWidth(widths: readonly number[], min = TAB_MIN_SEGMENT): number {
  const finite = widths.filter((w) => Number.isFinite(w) && w > 0);
  return Math.ceil(Math.max(min, ...finite));
}

/**
 * The pill's move from the first segment at [position] (a segment's index,
 * or between two mid slide). Physical points: in a right-to-left layout the
 * first segment is on the right, so the pill moves left.
 */
export function tabIndicatorX(position: number, segmentWidth: number, rtl: boolean): number {
  const x = position * segmentWidth;
  return x === 0 ? 0 : rtl ? -x : x;
}

/** The pill's move as an interpolation of the selected index, for [count] segments. */
export function tabIndicatorTrack(
  count: number,
  segmentWidth: number,
  rtl: boolean,
): { inputRange: number[]; outputRange: number[] } {
  const n = Math.max(2, count);
  const inputRange = Array.from({ length: n }, (_, i) => i);
  return { inputRange, outputRange: inputRange.map((i) => tabIndicatorX(i, segmentWidth, rtl)) };
}

/**
 * How much of segment [i]'s selected colour shows as the pill passes: all of
 * it with the pill on it, none a segment away.
 */
export function tabLabelTrack(i: number): { inputRange: number[]; outputRange: number[] } {
  return { inputRange: [i - 1, i, i + 1], outputRange: [0, 1, 0] };
}
