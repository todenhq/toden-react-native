import React from 'react';
import { Pressable, View, type StyleProp, type View as ViewHandle, type ViewStyle } from 'react-native';

import { radius, sizing, spacing } from '../config/theme';
import { useTheme } from './runtime';
import { UiText } from './Typography';
import { Icon, type IconName } from './Icon';
import { Spinner } from './Spinner';
import { useText } from '../i18n/useText';
import { logPress } from '../lib/click-log';

// Branded button — 1:1 with the Flutter SDK's UiButton:
//   • primary     — solid primary fill, onPrimary label
//   • outline     — transparent, 1.5px primary border, primary label
//   • ghost       — transparent, primary label
//   • destructive — error fill, white label
// Radius is `sm` (12px), height 48. No Liquid Glass on buttons (glass is reserved
// for the modal chrome / icon buttons, per the design).

export type ButtonVariant = 'primary' | 'outline' | 'ghost' | 'destructive';

export interface UiButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  leadingIcon?: IconName;
  /**
   * A leading element that is not a glyph (a country flag), drawn where
   * `leadingIcon` would be. `leadingIcon` wins when both are given.
   */
  leading?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  fullWidth?: boolean;
  /** Overrides the label colour: a ghost button set directly on a glass sheet. */
  labelColor?: string;
  /** Screen reader label, when the visible label alone is ambiguous. */
  accessibilityLabel?: string;
  /** Screen reader hint describing what the press does. */
  accessibilityHint?: string;
  /** The button's native view, for moving screen-reader focus to it (React 19 ref prop). */
  ref?: React.Ref<ViewHandle>;
  /** How far the one-line label may shrink to fit before it would clip (0.8 unless given). */
  minimumFontScale?: number;
}

export function UiButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  labelColor,
  leadingIcon,
  leading,
  style,
  fullWidth = true,
  accessibilityLabel,
  accessibilityHint,
  ref,
  minimumFontScale = 0.8,
}: UiButtonProps): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const isDisabled = disabled || loading || !onPress;
  // Named by its catalogue key for the verification timeline (lib/click-log.ts).
  const press = onPress ? () => { logPress([label, accessibilityLabel], t); onPress(); } : undefined;

  const fg =
    labelColor ??
    (variant === 'primary'
      ? colors.onPrimary
      : variant === 'destructive'
        ? '#FFFFFF'
        : colors.primary);
  const effectiveFg = isDisabled ? `${fg}80` : fg; // 50% alpha when disabled

  const bg =
    variant === 'primary'
      ? colors.primary
      : variant === 'destructive'
        ? colors.error
        : 'transparent';

  return (
    <Pressable
      ref={ref}
      onPress={isDisabled ? undefined : press}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        {
          height: sizing.buttonHeight,
          borderRadius: radius.sm,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: spacing.md,
          width: fullWidth ? '100%' : undefined,
          backgroundColor: isDisabled
            ? variant === 'primary'
              ? `${colors.primary}80`
              : variant === 'destructive'
                ? `${colors.error}80`
                : 'transparent'
            : bg,
          borderWidth: variant === 'outline' ? 1.5 : 0,
          borderColor: variant === 'outline' ? (isDisabled ? `${colors.primary}66` : colors.primary) : undefined,
          opacity: pressed ? 0.9 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <Spinner color={effectiveFg} size="small" />
      ) : (
        // `flexShrink: 1` on the ROW and the label: a Text in a row that cannot
        // shrink does not wrap, it OVERFLOWS and gets clipped. That was
        // invisible with the bundled font and cut "Continue" to "Continu" the
        // moment an org picked a wider one. A button label must never be
        // truncated by a branding choice, hence the shrink-to-fit as well.
        <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
          {leadingIcon ? (
            <View style={{ marginEnd: 8 }}>
              <Icon name={leadingIcon} size={18} color={effectiveFg} />
            </View>
          ) : leading ? (
            <View style={{ marginEnd: 8 }}>{leading}</View>
          ) : null}
          <UiText
            variant="button"
            color={effectiveFg}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={minimumFontScale}
            style={{ flexShrink: 1 }}
          >
            {label}
          </UiText>
        </View>
      )}
    </Pressable>
  );
}
