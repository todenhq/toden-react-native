import React, { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from './runtime';
import { useReduceMotion } from './StaggerIn';

// ---------------------------------------------------------------------------
// A success circle whose tick draws itself (the contact step's confirmed
// state, user request 2026-12-13): the stroke runs along the tick in 380 ms
// while the circle settles from 0.9 to 1. Reduced motion shows the finished
// tick at once. The circle and tick match the captured tick
// (viewfinder/CapturedTick.tsx). Decorative: the line beside it is what is
// read.
// ---------------------------------------------------------------------------

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The tick's path in a 24 box and its length, the dash the stroke draws along. */
const TICK = 'M5 13l4 4L19 7';
const TICK_LENGTH = 20;
export const DRAWN_CHECK_MS = 380;

export function DrawnCheck({ size = 72 }: { size?: number }): React.ReactElement {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const draw = useRef(new Animated.Value(reduceMotion ? 0 : TICK_LENGTH)).current;
  const settle = useRef(new Animated.Value(reduceMotion ? 1 : 0.9)).current;
  useEffect(() => {
    if (reduceMotion) {
      draw.setValue(0);
      settle.setValue(1);
      return;
    }
    // Two values on two drivers: an SVG prop cannot ride the native driver, the scale can.
    const stroke = Animated.timing(draw, { toValue: 0, duration: DRAWN_CHECK_MS, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    const scale = Animated.spring(settle, { toValue: 1, damping: 14, stiffness: 220, mass: 0.8, useNativeDriver: true });
    stroke.start();
    scale.start();
    return () => {
      stroke.stop();
      scale.stop();
    };
  }, [draw, settle, reduceMotion]);

  return (
    <Animated.View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.success,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ scale: settle }],
      }}
    >
      <Svg width={size / 2} height={size / 2} viewBox="0 0 24 24">
        <AnimatedPath
          d={TICK}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={TICK_LENGTH}
          strokeDashoffset={draw}
        />
      </Svg>
    </Animated.View>
  );
}
