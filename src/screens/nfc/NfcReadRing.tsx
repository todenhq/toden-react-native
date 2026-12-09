import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { spacing } from '../../config/theme';
import { useTheme } from '../../components/runtime';
import { useReduceMotion } from '../../components/StaggerIn';
import { UiText } from '../../components/Typography';
import { Icon } from '../../components/Icon';
import { tapHaptic } from '../../services/haptics';
import { nfcStageLabel, type NfcReadStage } from '../../emrtd';
import { nfcRingProgress } from './nfcRingProgress';
import { useText } from '../../i18n/useText';

// ---------------------------------------------------------------------------
// The chip read, once the chip is found (redesigned 2026-12-02, with the
// document scanner): one ring that fills as the read goes, the chip in its
// middle, and the current step in plain words. It replaced a five-line
// checklist of ticks and spinners.
//
// Android has no system sheet for a chip read, so this is what keeps a person
// from lifting the document mid-read: the ring keeps moving, and the words say
// to keep still. Once read, the ring closes and the tick a captured side shows
// (viewfinder/CapturedTick.tsx) pops in its middle.
// ---------------------------------------------------------------------------

const SIZE = 168;
const STROKE = 6;
const R = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * R;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function NfcReadRing({ stage }: { stage: NfcReadStage }): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const reduceMotion = useReduceMotion();
  const done = stage === 'done';
  const progress = nfcRingProgress(stage);
  const label = done ? t('nfc.chipRead') : nfcStageLabel(stage, t);

  // The ring eases to each step rather than jumping to it. JS-driven: SVG
  // props have no native driver.
  const drawn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const run = Animated.timing(drawn, {
      toValue: progress,
      duration: done ? 220 : 450,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    run.start();
    return () => run.stop();
  }, [drawn, progress, done]);

  // The tick pops in once read; it fades in with reduced motion.
  const tick = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!done) return undefined;
    const run = reduceMotion
      ? Animated.timing(tick, { toValue: 1, duration: 120, useNativeDriver: true })
      : Animated.spring(tick, { toValue: 1, damping: 14, stiffness: 220, mass: 0.8, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [tick, done, reduceMotion]);

  // Felt as the chip is found (this ring first shows then), so a person
  // watching the passport, not the screen, knows to keep still.
  useEffect(() => {
    tapHaptic();
  }, []);

  // Said as each step starts. Android reads the live region below; iOS has
  // none, so it is announced.
  const said = useRef<string | null>(null);
  useEffect(() => {
    if (said.current === label) return;
    said.current = label;
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(label);
  }, [label]);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('nfc.ring.reading')}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100), text: label }}
      accessibilityLiveRegion="polite"
      style={{ alignItems: 'center', alignSelf: 'stretch' }}
    >
      <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={SIZE} height={SIZE} style={{ position: 'absolute' }}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke={colors.border} strokeWidth={STROKE} fill="none" />
          <AnimatedCircle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            stroke={done ? colors.success : colors.primary}
            strokeWidth={STROKE}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
            strokeDashoffset={drawn.interpolate({ inputRange: [0, 1], outputRange: [CIRCUMFERENCE, 0] })}
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        </Svg>
        {done ? (
          <Animated.View
            style={{
              width: 72,
              height: 72,
              borderRadius: 36,
              backgroundColor: colors.success,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: tick,
              transform: reduceMotion ? [] : [{ scale: tick.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
            }}
          >
            <Svg width={36} height={36} viewBox="0 0 24 24">
              <Path d="M5 13l4 4L19 7" fill="none" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </Animated.View>
        ) : (
          <View
            style={{
              width: 88,
              height: 88,
              borderRadius: 44,
              backgroundColor: `${colors.primary}14`,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="nfc" size={40} color={colors.primary} />
          </View>
        )}
      </View>
      <View style={{ height: spacing.lg }} />
      <UiText variant="heading3" style={{ textAlign: 'center' }}>
        {label}
      </UiText>
      {done ? null : (
        <>
          <View style={{ height: spacing.xs }} />
          <UiText variant="bodyMedium" color={colors.textMuted} style={{ textAlign: 'center' }}>
            {t('nfc.ring.keepStill')}
          </UiText>
        </>
      )}
    </View>
  );
}
