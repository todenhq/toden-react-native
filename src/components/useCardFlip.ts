import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, type ViewStyle } from 'react-native';

import {
  crossfadeTrack,
  faceAngleTrack,
  faceOpacityTrack,
  flipDuration,
  flipTarget,
  FLIP_CURVE,
  FLIP_PERSPECTIVE,
  TAB_TURN,
  type CardFace,
} from '../lib/cardFlip';
import { useReduceMotion } from './StaggerIn';

// ─── A card turning over ──────────────────────────────────────────────────────
//
// The review's card (DocumentTile) and the viewer (DocumentViewer) both turn
// with this: one flip value on the native driver, run to the face asked for
// whenever it changes, from wherever it is (a second tap mid-turn sends it
// back the way it came, in the time that takes). The turn, the swap at the
// half and the cross-fade for reduced motion are lib/cardFlip.ts.

export type FaceStyle = Animated.WithAnimatedObject<ViewStyle>;

/**
 * The style each face wears for the card to show [face], turning the way
 * [sign] says (lib/cardFlip.ts: a tab's turn by default, a flick's the way
 * the finger went).
 */
export function useCardFlip(face: CardFace, sign?: 1 | -1): (side: CardFace) => FaceStyle {
  const reduceMotion = useReduceMotion();
  const progress = useRef(new Animated.Value(flipTarget(face))).current;
  const running = useRef<Animated.CompositeAnimation | null>(null);
  // The way round only changes with the card at rest, where either way looks
  // the same; a card sent back mid-turn goes back the way it came.
  const turning = useRef(false);
  const turnWay = useRef<1 | -1>(sign ?? TAB_TURN);
  if (!turning.current) turnWay.current = sign ?? TAB_TURN;

  useEffect(() => {
    const to = flipTarget(face);
    progress.stopAnimation((from) => {
      const duration = flipDuration(from, to, reduceMotion);
      if (duration === 0) {
        turning.current = false;
        return;
      }
      running.current = Animated.timing(progress, {
        toValue: to,
        duration,
        easing: reduceMotion ? Easing.out(Easing.quad) : Easing.bezier(...FLIP_CURVE),
        useNativeDriver: true,
      });
      turning.current = true;
      running.current.start(({ finished }) => {
        if (finished) turning.current = false;
      });
    });
  }, [face, progress, reduceMotion]);

  useEffect(() => () => running.current?.stop(), []);

  const way = turnWay.current;
  return useMemo(() => {
    const styles: Record<CardFace, FaceStyle> = {
      front: faceStyle('front'),
      back: faceStyle('back'),
    };
    function faceStyle(side: CardFace): FaceStyle {
      if (reduceMotion) return { opacity: progress.interpolate(crossfadeTrack(side)) };
      return {
        opacity: progress.interpolate(faceOpacityTrack(side)),
        backfaceVisibility: 'hidden',
        transform: [{ perspective: FLIP_PERSPECTIVE }, { rotateY: progress.interpolate(faceAngleTrack(side, way)) }],
      };
    }
    return (side: CardFace) => styles[side];
  }, [progress, reduceMotion, way]);
}
