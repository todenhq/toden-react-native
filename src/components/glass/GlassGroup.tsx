import React, { createContext, useContext } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { radius } from '../../config/theme';
import { useTheme } from '../runtime';
import { GlassSurface, supportsLiquidGlass } from './GlassSurface';

// GlassGroup — renders a set of header controls as a SINGLE Liquid Glass capsule
// on iOS 26 (one clean pill behind both icons) rather than two separate glass
// circles. The child icon buttons are passed `plain` so they don't draw their
// own glass — the capsule is the only glass surface, giving a crisp grouped look
// (like the iOS 26 navigation-bar control groups). On Android and iOS < 26 it is
// the soft capsule the Flutter and web SDKs draw: a 7% tint of the text colour
// inside a hairline in the border colour, 2pt round buttons of 36 x 32.

export interface GlassGroupProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Whether a button sits in the soft capsule (no Liquid Glass): it takes the capsule's smaller size. */
const SoftCapsuleContext = createContext(false);

/** True inside the soft capsule, where a header button is 36 x 32 as on Flutter. */
export function useInSoftCapsule(): boolean {
  return useContext(SoftCapsuleContext);
}

/** The soft capsule's button size, the Flutter SDK's header button. */
export const SOFT_CAPSULE_BUTTON = { width: 36, height: 32 } as const;

export function GlassGroup({ children, style }: GlassGroupProps): React.ReactElement {
  const { colors } = useTheme();
  const row: ViewStyle = { flexDirection: 'row', alignItems: 'center' };

  if (supportsLiquidGlass()) {
    return (
      <GlassSurface
        glassStyle="regular"
        interactive
        style={[row, { borderRadius: radius.full, paddingHorizontal: 4 }, style]}
      >
        {children}
      </GlassSurface>
    );
  }
  return (
    <View
      style={[
        row,
        {
          borderRadius: radius.full,
          borderWidth: 1,
          borderColor: colors.border,
          // A tint of the text colour, so the capsule reads on both themes.
          backgroundColor: `${colors.textDark}12`,
          padding: 2,
        },
        style,
      ]}
    >
      <SoftCapsuleContext.Provider value>{children}</SoftCapsuleContext.Provider>
    </View>
  );
}
