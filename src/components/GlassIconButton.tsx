import React from 'react';
import { Pressable, View } from 'react-native';

import { radius } from '../config/theme';
import { useTheme } from './runtime';
import { Icon, type IconName } from './Icon';
import { UiText } from './Typography';
import { GlassSurface, supportsLiquidGlass } from './glass/GlassSurface';
import { SOFT_CAPSULE_BUTTON, useInSoftCapsule } from './glass/GlassGroup';
import { useText } from '../i18n/useText';
import { logPress } from '../lib/click-log';

// Circular icon button for the header chrome (back / theme toggle / close).
// On iOS 26 it renders as an interactive Liquid Glass circle; elsewhere it's a
// borderless ghost icon with a generous tap target. This is where the user
// asked for Liquid Glass — the theme/close/back chrome icons.

export interface GlassIconButtonProps {
  icon?: IconName;
  /**
   * Short text beside the icon (the language picker's globe and "EN"). The
   * button widens to a pill to fit both.
   */
  label?: string;
  onPress?: () => void;
  size?: number;
  iconSize?: number;
  disabled?: boolean;
  /**
   * Skip this button's own glass surface — used when it sits inside a
   * {@link GlassGroup} that already provides one shared glass capsule, so the
   * group reads as a single piece of glass rather than two overlapping ones.
   */
  plain?: boolean;
  /** Accessible label for screen readers. */
  accessibilityLabel?: string;
  /** A small status dot at the icon's corner, in this colour (the tester control's pick). */
  dot?: string;
}

export function GlassIconButton({
  icon,
  label,
  onPress,
  size = 40,
  iconSize = 20,
  disabled = false,
  plain = false,
  accessibilityLabel,
  dot,
}: GlassIconButtonProps): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const enabled = !disabled && !!onPress;
  // Named by its accessible label's catalogue key for the verification timeline (lib/click-log.ts).
  const press = onPress ? () => { logPress([accessibilityLabel], t); onPress(); } : undefined;
  const iconColor = enabled ? `${colors.textDark}CC` : colors.textMuted; // ~0.8 alpha

  // A label sits beside the icon (the language picker's globe and "EN"), and
  // the circle widens to a pill to fit both.
  const mark = label ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      {icon ? <Icon name={icon} size={16} color={iconColor} /> : null}
      <UiText style={{ fontSize: 13, fontWeight: '600', letterSpacing: 0.3, color: iconColor }} numberOfLines={1}>
        {label}
      </UiText>
    </View>
  ) : icon ? (
    <Icon name={icon} size={iconSize} color={iconColor} />
  ) : null;
  // In the soft capsule (no Liquid Glass) a button is the Flutter SDK's 36 x 32.
  const soft = useInSoftCapsule() && plain;
  const height = soft ? SOFT_CAPSULE_BUTTON.height : size;
  const width = label ? undefined : soft ? SOFT_CAPSULE_BUTTON.width : size;
  const padding = width === undefined ? { paddingHorizontal: soft ? 10 : 12, minWidth: soft ? SOFT_CAPSULE_BUTTON.width : size } : null;

  const glyph = (
    <View
      style={{
        width,
        ...padding,
        height,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {mark}
    </View>
  );

  const content =
    !plain && supportsLiquidGlass() && enabled ? (
      <GlassSurface
        glassStyle="regular"
        interactive
        style={{
          width,
          ...padding,
          height: size,
          borderRadius: radius.full,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {mark}
      </GlassSurface>
    ) : (
      glyph
    );

  return (
    <Pressable
      onPress={enabled ? press : undefined}
      disabled={!enabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, transform: [{ scale: pressed ? 0.92 : 1 }] })}
    >
      {content}
      {dot ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: Math.round(height * 0.16),
            right: Math.round((width ?? size) * 0.2),
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: dot,
            borderWidth: 1.5,
            borderColor: colors.background,
          }}
        />
      ) : null}
    </Pressable>
  );
}
