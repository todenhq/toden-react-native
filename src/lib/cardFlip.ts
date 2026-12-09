// ---------------------------------------------------------------------------
// A document card turning over, front to back and back again (user,
// 2026-12-09: "clicking on front/back turns the front/back in a cool
// animation, like it shows when scanning the document").
//
// The turn is the capture flow's own: the sample in the camera's frame turns
// over between the two sides (components/viewfinder/DocumentGhost.tsx) in
// FLIP_MS on FLIP_CURVE at FLIP_PERSPECTIVE, and the review's card and the
// viewer turn with the same numbers, so the two read as one movement.
//
// One value drives it: 0 with the front up, 1 with the back up. Both faces
// turn together about the vertical axis, each hidden while it faces away,
// and they swap at a half, when the card is edge on. Going back runs the
// value the other way, so the card turns back the way it came. With reduced
// motion the faces cross-fade instead.
//
// Pure, so the turn, the swap and the side the review opens on are pinned by
// tests (__tests__/cardFlip.test.ts).
// ---------------------------------------------------------------------------

/** The turn's length, the capture flow's turn-over (DocumentGhost). */
export const FLIP_MS = 800;
/**
 * Switching sides on the review's card and in the viewer: faster than the
 * capture guide's turn, which teaches the motion, because here it answers a
 * tap or a flick (user decision 2026-12-09). Same curve and depth.
 */
export const SIDE_FLIP_MS = 450;
/** Its curve, slow at both ends as a card turned by hand: CSS cubic-bezier(0.65, 0, 0.35, 1). */
export const FLIP_CURVE = [0.65, 0, 0.35, 1] as const;
/** The perspective the faces turn in. */
export const FLIP_PERSPECTIVE = 900;
/** With reduced motion: a short cross-fade in place of the turn. */
export const FLIP_FADE_MS = 180;
/** Just before the half, where the face going away is still shown. */
const EDGE_ON = 0.499;

export type CardFace = 'front' | 'back';

/** The flip value a face rests at: 0 front up, 1 back up. */
export function flipTarget(face: CardFace): 0 | 1 {
  return face === 'back' ? 1 : 0;
}

/** The face that is up at [progress]: the front until the card is edge on. */
export function faceUp(progress: number): CardFace {
  return progress < 0.5 ? 'front' : 'back';
}

/**
 * Which way a tab's tap turns the card from the front to the back: the scan
 * guide's way (DocumentGhost turns its sample from 0 to +180 degrees, the
 * left edge coming towards the person and over to the right), and back the
 * other way. Not mirrored in a right-to-left language: the guide itself is
 * not, and web and Flutter turn the same way.
 */
export const TAB_TURN = 1 as const;

/**
 * The turn's sign for a flick that sends the card to [to]: the card turns
 * the way the finger moves. A flick to the left brings the right edge towards
 * the person and over to the left (the faces' angle falls), to the right the
 * opposite. Going back to the front runs the flip value the other way, so its
 * sign is the other way round. The finger's way is physical, so it needs no
 * mirroring for a right-to-left language.
 */
export function flickSign(dx: number, to: CardFace): 1 | -1 {
  const fingerTurn = dx < 0 ? -1 : 1;
  return (to === 'back' ? fingerTurn : -fingerTurn) as 1 | -1;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

/**
 * A face's turn about the vertical axis at [progress], in degrees: the front
 * from 0 to half a turn, the back from half a turn behind to 0, both the same
 * way round, as one card.
 */
export function faceAngle(face: CardFace, progress: number, sign: 1 | -1): number {
  const p = clamp01(progress);
  const degrees = face === 'front' ? p * 180 : (p - 1) * 180;
  return degrees === 0 ? 0 : sign * degrees;
}

/** A face's turn as an interpolation of the flip value. */
export function faceAngleTrack(face: CardFace, sign: 1 | -1): { inputRange: number[]; outputRange: string[] } {
  return { inputRange: [0, 1], outputRange: [`${faceAngle(face, 0, sign)}deg`, `${faceAngle(face, 1, sign)}deg`] };
}

/**
 * A face's opacity over the turn: shown while it faces the person, gone from
 * the half on, so only one face is ever drawn (Android does not always honour
 * a hidden back face on a turned view).
 */
export function faceOpacityTrack(face: CardFace): { inputRange: number[]; outputRange: number[] } {
  return {
    inputRange: [0, EDGE_ON, 0.5, 1],
    outputRange: face === 'front' ? [1, 1, 0, 0] : [0, 0, 1, 1],
  };
}

/** With reduced motion: the face fades as the value moves, nothing turns. */
export function crossfadeTrack(face: CardFace): { inputRange: number[]; outputRange: number[] } {
  return { inputRange: [0, 1], outputRange: face === 'front' ? [1, 0] : [0, 1] };
}

/**
 * How long the turn from [from] to [to] takes: the whole turn for a whole
 * turn, its share for a turn caught half way and sent back, so a change of
 * mind is answered at once rather than after a full turn.
 */
export function flipDuration(from: number, to: number, reduceMotion = false): number {
  const share = clamp01(Math.abs(to - from));
  if (share === 0) return 0;
  return Math.round((reduceMotion ? FLIP_FADE_MS : SIDE_FLIP_MS) * share);
}

// ─── The side the review shows ───────────────────────────────────────────────

/**
 * The side the review's card shows. It opens on the front, or on the first
 * side with a problem when the capture check found one; it stays on the side
 * the person chose, unless a problem turns up on the other side only, when it
 * turns to that one. One-sided documents only have a front.
 */
export function reviewSideFor(
  problemSides: readonly CardFace[],
  twoSided: boolean,
  current: CardFace | null = null,
): CardFace {
  if (!twoSided) return 'front';
  if (current && (problemSides.length === 0 || problemSides.includes(current))) return current;
  return problemSides[0] ?? current ?? 'front';
}

// ─── A flick across the review's card ────────────────────────────────────────

/** A drag this far across, and mostly across, is a flick and no longer a tap. */
export const FLICK_CLAIM = 10;
/** A flick this far across, or this fast (points per ms), turns the card. */
export const FLICK_DISTANCE = 56;
export const FLICK_VELOCITY = 0.4;

/**
 * Whether a finger that has moved [dx], [dy] from where it went down is
 * flicking across the card: far enough that it is not a tap, and much more
 * across than down, so the page still scrolls under a vertical drag.
 */
export function claimsFlick(dx: number, dy: number): boolean {
  return Math.abs(dx) > FLICK_CLAIM && Math.abs(dx) > 2 * Math.abs(dy);
}

/**
 * The side a flick across the card shows, or null when it points at the side
 * already shown: in a left-to-right language a flick to the left shows the
 * back and to the right the front; mirrored in a right-to-left one. The card
 * still turns the way the finger went (flickSign).
 */
export function flickTarget(dx: number, shown: CardFace, rtl: boolean): CardFace | null {
  if (dx === 0) return null;
  const towardsBack = rtl ? dx > 0 : dx < 0;
  const to: CardFace = towardsBack ? 'back' : 'front';
  return to === shown ? null : to;
}

/** Whether a flick let go at [dx], [dy], moving at [vx], turns the card over. */
export function isFlick(dx: number, dy: number, vx: number): boolean {
  if (Math.abs(dx) <= 1.5 * Math.abs(dy)) return false;
  return Math.abs(dx) > FLICK_DISTANCE || (Math.abs(dx) > 16 && Math.abs(vx) > FLICK_VELOCITY);
}
