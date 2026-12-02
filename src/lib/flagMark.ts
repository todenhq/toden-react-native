// The ringed flag's proportions (components/CountryFlag.tsx FlagMark), kept
// free of react-native so the sizes can be tested in node. The web and
// Flutter SDKs draw the same ring at the same sizes.

/** The ring runs in the flag's accent (or the organisation's colour) at this opacity. */
export const FLAG_RING_ALPHA = 0.55;

/**
 * How wide the ring around a flag of `size` (its whole diameter) is: 5 on the
 * 72 hero, 4 at list size (44), 3 in a field (32) or the comparison (36), and
 * 2 below 28, where the wrong-country sheet's buttons lead with a 24 mark
 * (user request 2026-12-01) and a thicker ring would leave little flag.
 */
export function flagRingWidth(size: number): number {
  if (size >= 64) return 5;
  if (size >= 40) return 4;
  if (size >= 28) return 3;
  return 2;
}

/** The flag's own diameter inside a mark of `size`: the ring touches it on both sides. */
export function flagInsideRing(size: number): number {
  return size - 2 * flagRingWidth(size);
}
