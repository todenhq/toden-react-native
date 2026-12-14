import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '../runtime';
import { useReduceMotion } from '../StaggerIn';

/** How long the tick stays before the flow moves on: long enough to register, short enough not to wait on. */
export const CAPTURED_TICK_MS = 600;

/** The badge's size: a 72pt success circle around a 36pt tick. */
export const CAPTURED_TICK_BADGE = 72;

/**
 * The tick's entrance, 0 to 1: a spring that pops it in, or a short fade with
 * reduced motion. `reduceMotion` comes back too, so the badge drops its scale.
 */
export function useCapturedTickPop(): { shown: Animated.Value; reduceMotion: boolean } {
  const reduceMotion = useReduceMotion();
  const shown = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const run = reduceMotion
      ? Animated.timing(shown, { toValue: 1, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true })
      : Animated.spring(shown, { toValue: 1, damping: 14, stiffness: 220, mass: 0.8, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [shown, reduceMotion]);
  return { shown, reduceMotion };
}

/**
 * The ticked circle on its own: a solid success circle with a white tick,
 * driven by `useCapturedTickPop`. The frame's tick below and a passed check's
 * tick (components/CheckPassedMark.tsx) both draw this one, so "done" looks
 * the same everywhere.
 */
export function CapturedTickBadge({
  shown,
  reduceMotion,
  size = CAPTURED_TICK_BADGE,
}: {
  shown: Animated.Value;
  reduceMotion: boolean;
  /** The circle's diameter; the tick inside is half of it. The submitted screen draws it at 88. */
  size?: number;
}): React.ReactElement {
  const { colors } = useTheme();
  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.success,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: shown,
        transform: reduceMotion ? [] : [{ scale: shown.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
      }}
    >
      <Svg width={size / 2} height={size / 2} viewBox="0 0 24 24">
        <Path d="M5 13l4 4L19 7" fill="none" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </Animated.View>
  );
}

/**
 * A side taken: the liveness step's tick (LivenessWindow's `challenge_passed`),
 * drawn in the document's frame (user, 2026-12-02). A soft wash of the success
 * colour over the window and a ticked circle that pops in; with reduced motion
 * it fades in instead.
 */
export function CapturedTick({
  x,
  y,
  width,
  height,
  radius,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}): React.ReactElement {
  const { colors } = useTheme();
  const { shown, reduceMotion } = useCapturedTickPop();

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width,
        height,
        borderRadius: radius,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Animated.View style={{ position: 'absolute', inset: 0, backgroundColor: `${colors.success}33`, opacity: shown }} />
      <CapturedTickBadge shown={shown} reduceMotion={reduceMotion} />
    </View>
  );
}
