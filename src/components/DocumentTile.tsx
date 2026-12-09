import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  View,
  type ImageSourcePropType,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { radius, spacing } from '../config/theme';
import { useTheme } from './runtime';
import { UiText } from './Typography';
import {
  cardCorner,
  ringFor,
  ringReach,
  tileRingPath,
  SWEEP_CURVE,
  SWEEP_DELAY_MS,
  SWEEP_FROM,
  SWEEP_MS,
  SWEEP_OPACITY,
  SWEEP_PEAK,
  SWEEP_TO,
  type TileRing,
} from '../lib/documentTile';
import type { CardFace } from '../lib/cardFlip';
import { useCardFlip, type FaceStyle } from './useCardFlip';

// ─── A captured document, shown as a card ─────────────────────────────────────
//
// The photo is the card (lib/documentTile.ts): the document's own shape,
// filled edge to edge, a real card's corners (never rounder than the
// workflow's), and the selfie's fine ring round it in four parts. The side's
// name is a small caption ABOVE it, not a chip over the picture. A faint
// light lies across it from the top left, and once, when it first appears, a
// soft band of light passes over it, as over a laminated card; not with
// reduced motion.
//
// Tapping it opens the viewer (DocumentViewer). Nothing is drawn over the
// picture to say so: the card is one large target, it presses in under the
// finger, it is announced as "View the front larger", and the review's own
// line says a photo can be tapped.
//
// Given a back (`backSource`), it is a two-sided card: `face` says which side
// is up, and changing it turns the card over inside its ring, as the capture
// flow's sample turns over (useCardFlip, lib/cardFlip.ts). The ring stays
// still, as the selfie's window does; only the card turns.

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Press feedback: the card gives a little under the finger. */
const PRESS_SCALE = 0.98;
const PRESS_MS = 120;

export interface DocumentTileProps {
  source: ImageSourcePropType;
  /** The other side: the card turns over to it when [face] is 'back'. */
  backSource?: ImageSourcePropType | null;
  /** The side up, for a card with a back. */
  face?: CardFace;
  /** Which way it turns over (lib/cardFlip.ts): a tab's way when absent, a flick's the finger's. */
  turn?: 1 | -1;
  /** The card's shape, width over height (an ID card ~1.586, a passport page 1.42). */
  aspect: number;
  /** The small caption above the card ("Front"). None on a thumbnail. */
  label?: string | null;
  /** The tile's width, its ring included. Fills its parent when absent. */
  width?: number;
  /** `card`: a real card's corners. `soft`: the workflow's corner (a page, a photo). */
  rounded?: 'card' | 'soft';
  /** Opens the viewer. */
  onPress?: () => void;
  /** What a screen reader says the card does ("View the front larger"). */
  accessibilityLabel: string;
  /** Drawn over the picture, inside the card (an upload's loader). */
  busyOverlay?: React.ReactNode;
  /** Drawn over the card, above the press target (actions of its own). */
  overlay?: React.ReactNode;
  disabled?: boolean;
  testID?: string;
  onError?: (error: unknown) => void;
}

export function DocumentTile({
  source,
  backSource,
  face = 'front',
  turn,
  aspect,
  label,
  width: fixedWidth,
  rounded = 'card',
  onPress,
  accessibilityLabel,
  busyOverlay,
  overlay,
  disabled = false,
  testID,
  onError,
}: DocumentTileProps): React.ReactElement {
  const { colors } = useTheme();
  const [measured, setMeasured] = useState<number | null>(null);
  const width = fixedWidth ?? measured;
  const ring: TileRing = ringFor(width ?? 320);
  const reach = ringReach(ring);
  const cardWidth = width != null ? Math.max(0, width - reach * 2) : null;
  const cardHeight = cardWidth != null && aspect > 0 ? cardWidth / aspect : null;
  // The workflow's corner caps every card; a thumbnail takes the smaller rung, as a 48 point picture did.
  const corner = cardCorner(cardWidth ?? 0, (width ?? 320) < 72 ? radius.xs : radius.sm, rounded);

  const onLayout = (e: LayoutChangeEvent) => {
    if (fixedWidth != null) return;
    const next = Math.round(e.nativeEvent.layout.width);
    setMeasured((prev) => (prev === next ? prev : next));
  };

  const press = useRef(new Animated.Value(1)).current;
  const pressTo = (toValue: number) =>
    Animated.timing(press, { toValue, duration: PRESS_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();

  return (
    <View testID={testID} style={fixedWidth != null ? { width: fixedWidth } : undefined}>
      {label ? (
        <UiText variant="bodySmall" color={colors.textMuted} numberOfLines={1} style={styles.caption}>
          {label}
        </UiText>
      ) : null}
      <View onLayout={onLayout} style={{ padding: reach }}>
        {width != null && cardHeight != null ? (
          <CardRing width={width} height={cardHeight + reach * 2} corner={corner} ring={ring} color={`${colors.textDark}40`} />
        ) : null}
        <AnimatedPressable
          onPress={disabled ? undefined : onPress}
          onPressIn={disabled || !onPress ? undefined : () => pressTo(PRESS_SCALE)}
          onPressOut={disabled || !onPress ? undefined : () => pressTo(1)}
          disabled={disabled || !onPress}
          // The ring round the card is part of the target: a thumbnail's card
          // alone is under 48 points.
          hitSlop={reach}
          accessibilityRole="imagebutton"
          accessibilityLabel={accessibilityLabel}
          accessibilityState={{ disabled: disabled || !onPress }}
          style={{ aspectRatio: aspect, transform: [{ scale: press }] }}
        >
          {backSource ? (
            <TurningFaces
              front={source}
              back={backSource}
              face={face}
              turn={turn}
              corner={corner}
              cardWidth={cardWidth}
              cardHeight={cardHeight}
              onError={onError}
            />
          ) : (
            <CardFaceView
              source={source}
              corner={corner}
              cardWidth={cardWidth}
              cardHeight={cardHeight}
              sweep
              onError={onError}
            />
          )}
          {busyOverlay ? (
            <View style={[StyleSheet.absoluteFill, { borderRadius: corner, overflow: 'hidden' }]}>{busyOverlay}</View>
          ) : null}
        </AnimatedPressable>
        {overlay ? (
          <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { margin: reach }]}>
            {overlay}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** The two sides of a card, turning over to [face]. */
function TurningFaces({
  front,
  back,
  face,
  turn,
  ...rest
}: {
  front: ImageSourcePropType;
  back: ImageSourcePropType;
  face: CardFace;
  turn?: 1 | -1;
  corner: number;
  cardWidth: number | null;
  cardHeight: number | null;
  onError?: (error: unknown) => void;
}): React.ReactElement {
  const faceStyle = useCardFlip(face, turn);
  // The light passes once over the side the card first shows.
  const [firstUp] = useState(face);
  return (
    <>
      <CardFaceView testID="face.front" source={front} style={faceStyle('front')} sweep={firstUp === 'front'} {...rest} />
      <CardFaceView testID="face.back" source={back} style={faceStyle('back')} sweep={firstUp === 'back'} {...rest} />
    </>
  );
}

/** One side of the card: the photo filling it, its laminate, its edge. */
function CardFaceView({
  source,
  corner,
  cardWidth,
  cardHeight,
  sweep = false,
  style,
  testID,
  onError,
}: {
  source: ImageSourcePropType;
  corner: number;
  cardWidth: number | null;
  cardHeight: number | null;
  sweep?: boolean;
  style?: FaceStyle;
  testID?: string;
  onError?: (error: unknown) => void;
}): React.ReactElement {
  const { colors } = useTheme();
  return (
    <Animated.View
      testID={testID}
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: corner, overflow: 'hidden', backgroundColor: colors.backgroundSecondary },
        style,
      ]}
    >
      <Image
        source={source}
        resizeMode="cover"
        style={StyleSheet.absoluteFill}
        onError={onError ? (e) => onError(e.nativeEvent?.error) : undefined}
      />
      {cardWidth != null && cardHeight != null ? <Laminate width={cardWidth} height={cardHeight} /> : null}
      {sweep && cardWidth != null && cardHeight != null ? <Sweep width={cardWidth} height={cardHeight} /> : null}
      {/* The card's hairline edge, light on a photo, as a real card's laminate edge. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.edge, { borderRadius: corner }]} />
    </Animated.View>
  );
}

/** The selfie's ring round the card: four parts, a gap at the middle of every side. */
function CardRing({
  width,
  height,
  corner,
  ring,
  color,
}: {
  width: number;
  height: number;
  corner: number;
  ring: TileRing;
  color: string;
}): React.ReactElement {
  const path = tileRingPath(width, height, corner, ring);
  return (
    <Svg pointerEvents="none" width={width} height={height} style={styles.ring}>
      <Path
        d={path.d}
        fill="none"
        stroke={color}
        strokeWidth={ring.line}
        strokeLinecap="round"
        strokeDasharray={path.dasharray}
        strokeDashoffset={path.dashoffset}
      />
    </Svg>
  );
}

/** A gradient id unique to this drawing (React's ids carry colons, which url(#…) does not take). */
function useGradientId(prefix: string): string {
  return `${prefix}${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

/** The laminate: a faint light from the top left, always there. */
function Laminate({ width, height }: { width: number; height: number }): React.ReactElement {
  const id = useGradientId('laminate');
  return (
    <Svg pointerEvents="none" width={width} height={height} style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id={id} cx="0" cy="0" rx="1.2" ry="0.8" fx="0" fy="0" gradientUnits="objectBoundingBox">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.1} />
          <Stop offset="0.55" stopColor="#FFFFFF" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill={`url(#${id})`} />
    </Svg>
  );
}

/**
 * The light passing once, on the native driver: the band moves from off the
 * card's left to off its right while fading in and out. Started only once
 * the system has said motion is not reduced.
 */
function Sweep({ width, height }: { width: number; height: number }): React.ReactElement | null {
  const id = useGradientId('sweep');
  const progress = useRef(new Animated.Value(0)).current;
  const [run, setRun] = useState(false);

  useEffect(() => {
    let alive = true;
    let anim: Animated.CompositeAnimation | null = null;
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => true)
      .then((reduced) => {
        if (!alive || reduced) return;
        setRun(true);
        anim = Animated.timing(progress, {
          toValue: 1,
          duration: SWEEP_MS,
          delay: SWEEP_DELAY_MS,
          easing: Easing.bezier(...SWEEP_CURVE),
          useNativeDriver: true,
        });
        anim.start(({ finished }) => {
          if (finished && alive) setRun(false);
        });
      });
    return () => {
      alive = false;
      anim?.stop();
    };
    // Once, when the card first appears: not again on a resize.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!run) return null;
  const band = width * 1.5;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        left: -width * 0.25,
        width: band,
        height,
        opacity: progress.interpolate({ inputRange: [...SWEEP_OPACITY.input], outputRange: [...SWEEP_OPACITY.output] }),
        transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [SWEEP_FROM * width, SWEEP_TO * width] }) }],
      }}
    >
      <Svg width={band} height={height}>
        <Defs>
          {/* About 105 degrees: the band leans a little, as light across a held card. */}
          <LinearGradient id={id} x1="0" y1="0.35" x2="1" y2="0.65" gradientUnits="objectBoundingBox">
            <Stop offset="0.38" stopColor="#FFFFFF" stopOpacity={0} />
            <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={SWEEP_PEAK} />
            <Stop offset="0.62" stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={band} height={height} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    marginBottom: spacing.xs,
  },
  ring: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  edge: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
});
