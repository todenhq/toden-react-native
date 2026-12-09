import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View, type ViewStyle } from 'react-native';

import { radius, spacing } from '../../config/theme';
import { IMMERSIVE_GLASS } from '../../components/viewfinder/immersiveGlass';
import { useTheme } from '../../components/runtime';
import { useReduceMotion } from '../../components/StaggerIn';
import { UiText } from '../../components/Typography';
import { Icon } from '../../components/Icon';
import { useText } from '../../i18n/useText';

// ---------------------------------------------------------------------------
// Surfaces for content over the camera.
//
// The room behind the camera can be any colour, so words never sit on it
// directly: each carries its own surface. Solid, in the flow's background
// colour, with its border: there is no blur to frost them with here.
// ---------------------------------------------------------------------------

/** One line fills the ends fully round; a wrapped second line keeps soft
 *  corners instead of being squeezed into a capsule. */
const PILL_RADIUS = 24;

export function Pill({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          // The document camera's dark glass (IMMERSIVE_GLASS, 2026-12-02).
          backgroundColor: IMMERSIVE_GLASS.fill,
          borderColor: IMMERSIVE_GLASS.border,
          borderWidth: 1,
          borderRadius: PILL_RADIUS,
          paddingHorizontal: 18,
          paddingVertical: 10,
          maxWidth: '100%',
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Panel({ children }: { children: React.ReactNode }): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.background,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radius.md,
        padding: spacing.md,
        alignSelf: 'stretch',
      }}
    >
      {children}
    </View>
  );
}

/**
 * The line on the bottom edge: what happens to the picture being taken.
 *
 * Shown from the moment the camera opens until the photo is taken, then it
 * fades out. It is one quiet line in the secondary text colour, so it does not
 * compete with the instruction above the window.
 */
export function Reassurance({ visible = true }: { visible?: boolean }): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(visible ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(opacity, {
      toValue: visible ? 1 : 0,
      duration: reduceMotion ? 0 : 250,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [visible, opacity, reduceMotion]);
  return (
    <Animated.View
      style={{ opacity }}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
    >
      <Pill>
        <Icon name="lock" size={13} color={IMMERSIVE_GLASS.caption} />
        <View style={{ width: 6 }} />
        <UiText variant="bodySmall" color={IMMERSIVE_GLASS.caption} style={{ flexShrink: 1 }}>
          {t('presence.camera.secure')}
        </UiText>
      </Pill>
    </Animated.View>
  );
}

/** How far through the gestures the person is, under the window: what the row
 *  of dots says in the sheet, in words. With head directions the line round
 *  the window already shows how far along the check is, so the count is for
 *  screen readers only (the line is a picture to them), as on web. */
export function StepCount({
  step,
  total,
  visuallyHidden = false,
}: {
  step: number;
  total: number;
  visuallyHidden?: boolean;
}): React.ReactElement {
  const t = useText();
  if (visuallyHidden) {
    // An empty point of a view: nothing on screen, still read and announced.
    // Not opacity 0, which a screen reader may skip.
    return (
      <View
        accessible
        accessibilityLabel={t('presence.camera.stepCount', { step, total })}
        accessibilityLiveRegion="polite"
        style={{ width: 1, height: 1 }}
      />
    );
  }
  return (
    <View style={{ alignItems: 'center' }}>
      <Pill>
        <UiText variant="bodySmall" color={IMMERSIVE_GLASS.text} style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>
          {t('presence.camera.stepCount', { step, total })}
        </UiText>
      </Pill>
    </View>
  );
}
