import React, { useEffect, useRef } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from './runtime';
import { useReduceMotion } from './StaggerIn';
import { useText } from '../i18n/useText';

// ─── A picture on its way ───────────────────────────────────────────────────
//
// Where a restored upload's picture is being fetched (lib/restoredMedia.ts):
// a soft block in the picture's own size and corners, so nothing moves when
// it lands. It pulses as LineSkeleton does, so the SDK has one skeleton
// language, and holds still under reduced motion.

export function PreviewSkeleton({ style }: { style: StyleProp<ViewStyle> }): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const reduceMotion = useReduceMotion();
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduceMotion) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.45, duration: 600, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduceMotion]);

  return (
    <Animated.View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('general.loading')}
      accessibilityState={{ busy: true }}
      style={[style, { backgroundColor: colors.primary100, opacity: reduceMotion ? 0.7 : pulse }]}
    />
  );
}
