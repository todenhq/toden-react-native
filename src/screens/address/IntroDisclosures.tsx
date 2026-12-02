import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { radius, spacing } from '../../config/theme';
import { useTheme } from '../../components/runtime';
import { Icon, type IconName } from '../../components/Icon';
import { UiText } from '../../components/Typography';
import { useReduceMotion } from '../../components/StaggerIn';
import { useText } from '../../i18n/useText';
import type { TextFn } from '../../i18n/types';

// ---------------------------------------------------------------------------
// The intro screen's three plain-language disclosures — the OkHi-patterned
// consent copy a data protection review asks to see — as a single-open
// accordion.
//
// The body stays MOUNTED inside a clipped Animated.View so its natural height
// can be measured by onLayout and then animated; RN has no auto-height
// transition, and LayoutAnimation needs an experimental opt-in on Android.
// This uses the SDK's own Animated idiom and works the same on both platforms.
//
// The copy lives in i18n/defaults/address-intro.ts; keep it in lockstep with
// the web and Flutter SDKs.
// ---------------------------------------------------------------------------

const disclosuresFor = (background: boolean, t: TextFn): Array<{ icon: IconName; title: string; body: string }> => [
  {
    icon: 'circle-help',
    title: t('address.intro.howItWorks.title'),
    body: t(background ? 'address.intro.howItWorks.body.background' : 'address.intro.howItWorks.body'),
  },
  { icon: 'sliders', title: t('address.intro.control.title'), body: t('address.intro.control.body') },
  { icon: 'shield', title: t('address.intro.privacy.title'), body: t('address.intro.privacy.body') },
];

export function IntroDisclosures({
  background = false,
}: {
  /** The workflow opts into OS geofencing: the copy says the app can be closed. */
  background?: boolean;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const DISCLOSURES = disclosuresFor(background, t);
  return (
    // The chip intro's soft grouped card (BackgroundAskParts AskReasons;
    // 2026-12-02): no border, a hairline between rows, a round tinted tile.
    <View style={{ borderRadius: radius.lg, backgroundColor: colors.surfaceSoft, overflow: 'hidden' }}>
      {DISCLOSURES.map((d, i) => (
        <DisclosureRow
          key={d.title}
          icon={d.icon}
          title={d.title}
          body={d.body}
          open={openIdx === i}
          divider={i < DISCLOSURES.length - 1}
          onToggle={() => setOpenIdx(openIdx === i ? null : i)}
        />
      ))}
    </View>
  );
}

function DisclosureRow({
  icon,
  title,
  body,
  open,
  divider,
  onToggle,
}: {
  icon: IconName;
  title: string;
  body: string;
  open: boolean;
  divider: boolean;
  onToggle: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const [bodyHeight, setBodyHeight] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(open ? 1 : 0);
      return;
    }
    Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: 240,
      // Height cannot be driven natively, and the chevron rides the same value
      // so the two stay in step.
      useNativeDriver: false,
    }).start();
  }, [open, progress, reduceMotion]);

  return (
    <View
      style={divider ? { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border } : undefined}
    >
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={title}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          padding: spacing.md,
          backgroundColor: pressed ? `${colors.primary}0F` : 'transparent',
        })}
      >
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: `${colors.primary}24`,
          }}
        >
          <Icon name={icon} size={20} color={colors.primary} />
        </View>
        <UiText variant="heading3" style={{ flex: 1 }}>
          {title}
        </UiText>
        <Animated.View
          style={{
            transform: [
              {
                rotate: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0deg', '180deg'],
                }),
              },
            ],
          }}
        >
          <Icon name="chevron-down" size={16} color={colors.textSecondary} />
        </Animated.View>
      </Pressable>

      <Animated.View
        style={{
          overflow: 'hidden',
          opacity: progress,
          // 0 until the body has been measured, so nothing flashes on the
          // first frame.
          height: progress.interpolate({ inputRange: [0, 1], outputRange: [0, bodyHeight] }),
        }}
      >
        <View
          // Text, never a target — and out of flow it would otherwise sit over
          // the rows below on any platform that declines to clip it.
          pointerEvents="none"
          // POSITIONED ABSOLUTELY, and that is the whole trick. A plain child
          // of this clipped, zero-height box reports its natural height, which
          // is why the pattern looks safe — but TEXT does not: it is measured
          // inside a bounded box, so the available height of zero clamps it to
          // zero. The row then animated open to the padding alone and every
          // disclosure expanded to an empty strip. Out of flow the text is
          // measured with no height constraint at all, so what comes back is
          // the real thing.
          onLayout={(e) => {
            const measured = Math.round(e.nativeEvent.layout.height);
            if (measured > 0 && measured !== bodyHeight) setBodyHeight(measured);
          }}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            paddingLeft: spacing.md + 40 + spacing.md,
            paddingRight: spacing.md,
            paddingBottom: spacing.md,
          }}
        >
          <UiText variant="bodyMedium" color={colors.textSecondary} style={{ lineHeight: 21 }}>
            {body}
          </UiText>
        </View>
      </Animated.View>
    </View>
  );
}
