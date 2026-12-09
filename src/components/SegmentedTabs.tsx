import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { radius } from '../config/theme';
import {
  tabIndicatorTrack,
  tabLabelTrack,
  tabSegmentWidth,
  TAB_SLIDE_CURVE,
  TAB_SLIDE_MS,
} from '../lib/segmentedTabs';
import { useFlowLanguage } from '../i18n/useFlowLanguage';
import { useTheme } from './runtime';
import { useReduceMotion } from './StaggerIn';
import { UiText } from './Typography';
import { CROPPER_STAGE } from './DocumentCropper';
import { IMMERSIVE_GLASS } from './viewfinder/immersiveGlass';

// ─── A small tab list whose pill slides ───────────────────────────────────────
//
// The Front / Back switch above the review's card and in the viewer (user,
// 2026-12-09: "there should be a smooth animation between the front/back
// tab"). The selected pill SLIDES to the segment tapped while the labels'
// colours cross-fade, both from one value on the native driver
// (lib/segmentedTabs.ts); with reduced motion it moves at once.
//
// Two looks: `surface` on a step (the workflow's soft fill and its corner,
// never rounder), `glass` on the viewer's black stage (the crop screen's
// round dark glass). A segment can carry a small warning dot: that side's
// photo has a problem. A screen reader hears a tab list of tabs, the
// selected one said so.

export interface SegmentedTab {
  id: string;
  label: string;
  /** A small warning dot: this side needs another look. */
  warn?: boolean;
  /** What a screen reader says for it, when more than its label. */
  accessibilityLabel?: string;
}

/** Room round the pill inside the track. */
const PAD = 3;

export function SegmentedTabs({
  tabs,
  index,
  onChange,
  tone = 'surface',
  accessibilityLabel,
  testID,
}: {
  tabs: readonly SegmentedTab[];
  index: number;
  onChange: (index: number) => void;
  tone?: 'surface' | 'glass';
  /** What the list is ("Side of the document"). */
  accessibilityLabel?: string;
  /** Each segment's testID is this, a dot, and its id. */
  testID: string;
}): React.ReactElement {
  const { colors, mode } = useTheme();
  const { rtl } = useFlowLanguage();
  const reduceMotion = useReduceMotion();

  // Every segment as wide as the widest label, measured once per set of
  // labels (keyed by them, so another language measures again).
  const labels = tabs.map((tab) => tab.label).join('\u0000');
  const natural = useRef<{ key: string; widths: number[] }>({ key: labels, widths: [] });
  const [measured, setMeasured] = useState<{ key: string; width: number } | null>(null);
  const segment = measured?.key === labels ? measured.width : null;
  const onSegmentLayout = (i: number) => (e: LayoutChangeEvent) => {
    if (segment != null) return;
    if (natural.current.key !== labels) natural.current = { key: labels, widths: [] };
    natural.current.widths[i] = e.nativeEvent.layout.width;
    const widths = natural.current.widths;
    if (widths.filter((w) => w > 0).length === tabs.length) setMeasured({ key: labels, width: tabSegmentWidth(widths) });
  };

  const position = useRef(new Animated.Value(index)).current;
  useEffect(() => {
    if (reduceMotion) {
      position.stopAnimation();
      position.setValue(index);
      return undefined;
    }
    const slide = Animated.timing(position, {
      toValue: index,
      duration: TAB_SLIDE_MS,
      easing: Easing.bezier(...TAB_SLIDE_CURVE),
      useNativeDriver: true,
    });
    slide.start();
    return () => slide.stop();
  }, [index, position, reduceMotion]);

  const glass = tone === 'glass';
  const trackRadius = glass ? radius.full : radius.sm;
  const pillRadius = glass ? radius.full : Math.max(0, radius.sm - PAD);
  const offColour = glass ? IMMERSIVE_GLASS.text : colors.textMuted;
  const onColour = glass ? CROPPER_STAGE : colors.textDark;
  const pillColour = glass ? '#FFFFFF' : mode === 'dark' ? colors.border : colors.background;

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.track,
        glass ? styles.glassTrack : { backgroundColor: colors.backgroundSecondary },
        { borderRadius: trackRadius, opacity: segment == null ? 0 : 1 },
      ]}
    >
      {segment != null ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pill,
            glass ? null : styles.pillShadow,
            {
              width: segment,
              borderRadius: pillRadius,
              backgroundColor: pillColour,
              transform: [{ translateX: position.interpolate(tabIndicatorTrack(tabs.length, segment, rtl)) }],
            },
          ]}
        />
      ) : null}
      {tabs.map((tab, i) => {
        const selected = i === index;
        return (
          <Pressable
            key={tab.id}
            testID={`${testID}.${tab.id}`}
            onLayout={onSegmentLayout(i)}
            onPress={() => {
              if (i !== index) onChange(i);
            }}
            accessibilityRole="tab"
            accessibilityLabel={tab.accessibilityLabel ?? tab.label}
            accessibilityState={{ selected }}
            hitSlop={glass ? undefined : { top: 4, bottom: 4 }}
            style={[styles.segment, glass ? styles.glassSegment : styles.surfaceSegment, segment != null ? { width: segment } : null]}
          >
            <View>
              <UiText variant="label" color={offColour} numberOfLines={1} style={styles.label}>
                {tab.label}
              </UiText>
              {/* The selected colour over it, faded in as the pill arrives. */}
              <Animated.View
                pointerEvents="none"
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
                style={[
                  StyleSheet.absoluteFill,
                  { opacity: position.interpolate({ ...tabLabelTrack(i), extrapolate: 'clamp' }) },
                ]}
              >
                <UiText variant="label" color={onColour} numberOfLines={1} style={styles.label}>
                  {tab.label}
                </UiText>
              </Animated.View>
            </View>
            {tab.warn ? (
              <View testID={`${testID}.${tab.id}.warning`} style={[styles.dot, { backgroundColor: colors.warning }]} />
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignSelf: 'center',
    padding: PAD,
  },
  glassTrack: {
    backgroundColor: IMMERSIVE_GLASS.fill,
    borderWidth: 1,
    borderColor: IMMERSIVE_GLASS.border,
  },
  pill: {
    position: 'absolute',
    top: PAD,
    bottom: PAD,
    start: PAD,
  },
  pillShadow: {
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  segment: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  glassSegment: {
    minHeight: 44,
  },
  surfaceSegment: {
    minHeight: 36,
  },
  label: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    textAlign: 'center',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginStart: 6,
  },
});
