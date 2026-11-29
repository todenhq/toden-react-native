import React, { useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';

import { withAlpha } from '../config/theme';
import { Icon } from './Icon';
import { useTheme } from './runtime';

// A bank's logo beside its name in the bank account step.
//
// A logo fills a white circle (a square logo becomes a round badge, a wordmark
// sits across it), white in both themes because logos are drawn for white.
// Around it, touching it, runs a thick ring in the logo's own colour (served
// with the bank list as `logoColor`), strong enough to read as the bank's own
// colour and a little transparent so it frames the logo rather than
// competing. While a logo loads the circle is a quiet placeholder and the logo
// fades in once it arrives, so a long list never pops. A bank with no logo, or one that fails to load, shows a bank building
// in the organisation's colour, ringed the same way: every row still has a
// mark, and none of them pretends to be a brand. The fade is opacity only,
// which reduced motion allows.

const RING_ALPHA = 0.55;

/** `size` is the whole mark, ring included: 44 in the list, 32 in the field. */
export function BankLogo({ logo, color, size = 44 }: { logo?: string | null; color?: string | null; size?: number }): React.ReactElement {
  const { colors } = useTheme();
  const [state, setState] = useState<'loading' | 'loaded' | 'failed'>(logo ? 'loading' : 'failed');
  const opacity = useRef(new Animated.Value(0)).current;
  const ringWidth = size >= 40 ? 4 : 3;
  const inner = size - 2 * ringWidth;
  const innerCircle = { width: inner, height: inner, borderRadius: inner / 2 };
  const brand = withAlpha(colors.primary, RING_ALPHA, colors.background);

  const ring = (ringColor: string, child: React.ReactElement): React.ReactElement => (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: ringWidth,
        borderColor: ringColor,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {child}
    </View>
  );

  if (!logo || state === 'failed') {
    return ring(
      brand,
      <View style={[innerCircle, { backgroundColor: colors.primary100, alignItems: 'center', justifyContent: 'center' }]}>
        <Icon name="landmark" size={Math.round(inner * 0.5)} color={colors.primary} strokeWidth={1.8} />
      </View>,
    );
  }

  const logoRing = color && /^#[0-9a-f]{6}$/i.test(color) ? withAlpha(color, RING_ALPHA, colors.background) : brand;
  return ring(
    logoRing,
    <View style={[innerCircle, { backgroundColor: state === 'loaded' ? '#FFFFFF' : colors.backgroundSecondary, overflow: 'hidden' }]}>
      <Animated.Image
        source={{ uri: logo }}
        resizeMode="contain"
        fadeDuration={0}
        onLoad={() => {
          setState('loaded');
          Animated.timing(opacity, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
        }}
        onError={() => setState('failed')}
        style={[innerCircle, { opacity }]}
      />
    </View>,
  );
}
