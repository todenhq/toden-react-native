import {
  tabIndicatorTrack,
  tabIndicatorX,
  tabLabelTrack,
  tabSegmentWidth,
  TAB_MIN_SEGMENT,
  TAB_SLIDE_CURVE,
  TAB_SLIDE_MS,
} from '../lib/segmentedTabs';

// The Front / Back tab's sliding pill (lib/segmentedTabs.ts,
// components/SegmentedTabs.tsx).

describe('the tab’s segments', () => {
  it('are all as wide as the widest label, in whole points', () => {
    expect(tabSegmentWidth([92.4, 120.2])).toBe(121);
  });

  it('are never narrower than a comfortable target', () => {
    expect(tabSegmentWidth([40, 52])).toBe(TAB_MIN_SEGMENT);
    expect(tabSegmentWidth([])).toBe(TAB_MIN_SEGMENT);
    expect(tabSegmentWidth([Number.NaN, -1])).toBe(TAB_MIN_SEGMENT);
  });
});

describe('the pill', () => {
  it('slides in about a quarter of a second on a strong ease-out', () => {
    expect(TAB_SLIDE_MS).toBeGreaterThanOrEqual(250);
    expect(TAB_SLIDE_MS).toBeLessThanOrEqual(320);
    expect(TAB_SLIDE_CURVE).toEqual([0.23, 1, 0.32, 1]);
  });

  it('moves a segment’s width per segment', () => {
    expect(tabIndicatorX(0, 100, false)).toBe(0);
    expect(tabIndicatorX(1, 100, false)).toBe(100);
    expect(tabIndicatorX(0.5, 100, false)).toBe(50);
  });

  it('moves left in a right-to-left layout, where the first segment is on the right', () => {
    expect(tabIndicatorX(1, 100, true)).toBe(-100);
    expect(tabIndicatorX(0, 100, true)).toBe(0);
  });

  it('is an interpolation of the selected index', () => {
    expect(tabIndicatorTrack(2, 96, false)).toEqual({ inputRange: [0, 1], outputRange: [0, 96] });
    expect(tabIndicatorTrack(3, 96, true)).toEqual({ inputRange: [0, 1, 2], outputRange: [0, -96, -192] });
  });
});

describe('the labels', () => {
  it('take the selected colour as the pill arrives, and lose it as it leaves', () => {
    expect(tabLabelTrack(0)).toEqual({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] });
    expect(tabLabelTrack(1)).toEqual({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] });
  });
});
