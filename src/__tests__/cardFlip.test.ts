import { readFileSync } from 'fs';
import { join } from 'path';

import {
  claimsFlick,
  crossfadeTrack,
  faceAngle,
  faceAngleTrack,
  faceOpacityTrack,
  faceUp,
  flickSign,
  flickTarget,
  flipDuration,
  flipTarget,
  isFlick,
  reviewSideFor,
  TAB_TURN,
  FLICK_CLAIM,
  FLICK_DISTANCE,
  FLIP_CURVE,
  FLIP_FADE_MS,
  FLIP_MS,
  SIDE_FLIP_MS,
  FLIP_PERSPECTIVE,
} from '../lib/cardFlip';

// The document card turning over between its sides (lib/cardFlip.ts), on the
// review and in the viewer, with the capture flow's own turn-over numbers.

/** An interpolation's value at [x], as Animated computes it (piecewise linear, clamped). */
function at(track: { inputRange: number[]; outputRange: number[] }, x: number): number {
  const { inputRange: i, outputRange: o } = track;
  if (x <= i[0]!) return o[0]!;
  for (let k = 1; k < i.length; k++) {
    if (x <= i[k]!) {
      const span = i[k]! - i[k - 1]!;
      return span === 0 ? o[k]! : o[k - 1]! + ((x - i[k - 1]!) / span) * (o[k]! - o[k - 1]!);
    }
  }
  return o[o.length - 1]!;
}

describe('the turn', () => {
  it('is the capture flow’s turn-over: 800 ms, slow at both ends, in a 900 perspective', () => {
    expect(FLIP_MS).toBe(800);
    expect(FLIP_CURVE).toEqual([0.65, 0, 0.35, 1]);
    expect(FLIP_PERSPECTIVE).toBe(900);
  });

  it('rests at 0 with the front up and 1 with the back up', () => {
    expect(flipTarget('front')).toBe(0);
    expect(flipTarget('back')).toBe(1);
  });

  it('swaps faces when the card is edge on, at a half', () => {
    expect(faceUp(0)).toBe('front');
    expect(faceUp(0.49)).toBe('front');
    expect(faceUp(0.5)).toBe('back');
    expect(faceUp(1)).toBe('back');
  });

  it('turns both faces the same way round, as one card, each edge on at the half', () => {
    for (const sign of [1, -1] as const) {
      expect(faceAngle('front', 0, sign)).toBe(0);
      expect(faceAngle('front', 0.5, sign)).toBe(90 * sign);
      expect(faceAngle('front', 1, sign)).toBe(180 * sign);
      expect(faceAngle('back', 0, sign)).toBe(-180 * sign);
      expect(faceAngle('back', 0.5, sign)).toBe(-90 * sign);
      expect(faceAngle('back', 1, sign)).toBe(0);
      // Half a turn apart all the way.
      for (const p of [0.1, 0.3, 0.7, 0.9]) expect(faceAngle('front', p, sign) - faceAngle('back', p, sign)).toBeCloseTo(180 * sign);
    }
  });

  it('turns from a tab the scan guide’s way, in every language, as the guide does', () => {
    expect(TAB_TURN).toBe(1);
    // The guide turns the side just taken from 0 to 180 degrees and the next from -180 to 0.
    const ghost = readFileSync(join(__dirname, '..', 'components/viewfinder/DocumentGhost.tsx'), 'utf8');
    expect(ghost).toContain("face('0deg', '180deg'");
    expect(ghost).toContain("face('-180deg', '0deg'");
    expect(ghost).not.toMatch(/rtl|useFlowLanguage/);
    expect(faceAngleTrack('front', TAB_TURN)).toEqual({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
    expect(faceAngleTrack('back', TAB_TURN)).toEqual({ inputRange: [0, 1], outputRange: ['-180deg', '0deg'] });
  });

  it('turns from a flick the way the finger went, whichever side it starts on', () => {
    // How the front face's angle moves over the turn: falling is the right
    // edge coming towards the person and over to the left.
    const fall = (dx: number, to: 'front' | 'back') => {
      const sign = flickSign(dx, to);
      const from = to === 'back' ? 0 : 1;
      return Math.sign(faceAngle('front', 1 - from, sign) - faceAngle('front', from, sign));
    };
    expect(fall(-80, 'back')).toBe(-1);
    expect(fall(-80, 'front')).toBe(-1);
    expect(fall(80, 'back')).toBe(1);
    expect(fall(80, 'front')).toBe(1);
  });

  it('shows only the face towards the person', () => {
    const front = faceOpacityTrack('front');
    const back = faceOpacityTrack('back');
    for (const p of [0, 0.25, 0.49]) expect([at(front, p), at(back, p)]).toEqual([1, 0]);
    for (const p of [0.5, 0.75, 1]) expect([at(front, p), at(back, p)]).toEqual([0, 1]);
  });

  it('cross-fades instead with reduced motion', () => {
    expect(at(crossfadeTrack('front'), 0.5)).toBe(0.5);
    expect(at(crossfadeTrack('back'), 1)).toBe(1);
    expect(flipDuration(0, 1, true)).toBe(FLIP_FADE_MS);
  });

  it('answers a change of mind mid-turn in the time it takes to go back', () => {
    // Switching sides answers a tap: faster than the guide's teaching turn.
    expect(SIDE_FLIP_MS).toBeLessThan(FLIP_MS);
    expect(flipDuration(0, 1)).toBe(SIDE_FLIP_MS);
    expect(flipDuration(0.25, 0)).toBe(Math.round(SIDE_FLIP_MS / 4));
    expect(flipDuration(1, 1)).toBe(0);
  });
});

describe('the side the review shows', () => {
  it('opens on the front, or on the first side with a problem', () => {
    expect(reviewSideFor([], true)).toBe('front');
    expect(reviewSideFor(['back'], true)).toBe('back');
    expect(reviewSideFor(['back', 'front'], true)).toBe('back');
  });

  it('stays where the person turned it, unless a problem is only on the other side', () => {
    expect(reviewSideFor([], true, 'back')).toBe('back');
    expect(reviewSideFor(['front', 'back'], true, 'back')).toBe('back');
    expect(reviewSideFor(['back'], true, 'front')).toBe('back');
  });

  it('only has a front for a one-sided document', () => {
    expect(reviewSideFor(['back'], false, 'back')).toBe('front');
  });
});

describe('a flick across the review’s card', () => {
  it('takes the touch only once the finger is clearly moving across, so a tap opens the viewer', () => {
    expect(claimsFlick(FLICK_CLAIM, 0)).toBe(false);
    expect(claimsFlick(FLICK_CLAIM + 2, 3)).toBe(true);
    // Mostly down: the page scrolls.
    expect(claimsFlick(14, 10)).toBe(false);
  });

  it('shows the back on a flick to the left and the front on a flick to the right', () => {
    expect(flickTarget(-80, 'front', false)).toBe('back');
    expect(flickTarget(80, 'back', false)).toBe('front');
  });

  it('does nothing on a flick towards the side already shown', () => {
    expect(flickTarget(80, 'front', false)).toBeNull();
    expect(flickTarget(-80, 'back', false)).toBeNull();
    expect(flickTarget(0, 'front', false)).toBeNull();
  });

  it('is mirrored in a right-to-left language', () => {
    expect(flickTarget(80, 'front', true)).toBe('back');
    expect(flickTarget(-80, 'back', true)).toBe('front');
    expect(flickTarget(-80, 'front', true)).toBeNull();
    expect(flickTarget(80, 'back', true)).toBeNull();
  });

  it('turns the card on a long drag or a quick flick, not a nudge or a diagonal', () => {
    expect(isFlick(-(FLICK_DISTANCE + 1), 4, 0)).toBe(true);
    expect(isFlick(FLICK_DISTANCE + 1, 0, 0)).toBe(true);
    expect(isFlick(-24, 2, -0.6)).toBe(true);
    expect(isFlick(-24, 2, -0.1)).toBe(false);
    expect(isFlick(-10, 0, -2)).toBe(false);
    expect(isFlick(80, 70, 1)).toBe(false);
  });
});
