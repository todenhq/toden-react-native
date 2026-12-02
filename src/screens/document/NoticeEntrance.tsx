import React, { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';

import { useReduceMotion } from '../../components/StaggerIn';

// The capture check notice's arrival: a 200 ms ease-out fade with a 6 px rise.
// It replaces the Continue button the applicant just pressed, so it should be
// noticed without startling: short, small, and settling rather than bouncing.
// Reduced motion draws it in place at once.

const DURATION_MS = 200;
const RISE_PX = 6;

export function NoticeEntrance({ children }: { children: React.ReactNode }): React.ReactElement {
  const reduceMotion = useReduceMotion();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) return;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: DURATION_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, reduceMotion]);

  if (reduceMotion) return <>{children}</>;

  return (
    <Animated.View
      style={{
        opacity: progress,
        transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [RISE_PX, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}
