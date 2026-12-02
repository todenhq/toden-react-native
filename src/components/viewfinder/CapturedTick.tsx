import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '../runtime';
import { useReduceMotion } from '../StaggerIn';

/** How long the tick stays before the flow moves on: long enough to register, short enough not to wait on. */
export const CAPTURED_TICK_MS = 600;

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
  const reduceMotion = useReduceMotion();
  const shown = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const run = reduceMotion
      ? Animated.timing(shown, { toValue: 1, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true })
      : Animated.spring(shown, { toValue: 1, damping: 14, stiffness: 220, mass: 0.8, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [shown, reduceMotion]);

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
      <Animated.View
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          backgroundColor: colors.success,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: shown,
          transform: reduceMotion ? [] : [{ scale: shown.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
        }}
      >
        <Svg width={36} height={36} viewBox="0 0 24 24">
          <Path d="M5 13l4 4L19 7" fill="none" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </Animated.View>
    </View>
  );
}
