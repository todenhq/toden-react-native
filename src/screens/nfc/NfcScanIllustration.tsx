import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { useTheme } from '../../components/runtime';
import { useText } from '../../i18n/useText';

/**
 * The NFC scan illustration, ported 1:1 from the web SDK's
 * `NfcScanIllustration` — same 320×240 geometry, same three beats: a document
 * with a CHIP, a phone held over it, a FIELD between them. The web component
 * is the design source of truth; every coordinate here matches it digit for
 * digit so the builder preview (web) and the live mobile screen stay the same
 * picture. Change the web one first, then mirror.
 *
 * Exactly ONE element is `primary`: the field. Everything else is neutral
 * theme tokens, so it inherits an org's palette and works in both modes.
 *
 * Animated here first (2026-12-02; the web follows when it is ported): the
 * document and the phone slide together, the field switches on once they
 * meet, and the phone leans in with each pulse. Simplified the same day: no
 * glow rings behind the arcs, three arcs not four, finer lines, a calmer
 * tilt, and the phone without its buttons and caption bars.
 */

/** Where the field originates: on the phone's edge, at antenna height. */
const COUPLING = { x: 173, y: 88 } as const;

/** Arc radii, innermost first — each is one "ripple" of the field. */
const WAVES = [
  { r: 16, opacity: 0.9, delay: 0 },
  { r: 28, opacity: 0.65, delay: 150 },
  { r: 40, opacity: 0.42, delay: 300 },
] as const;

/** Half-angle of the fan, in degrees. */
const SPREAD = 56;

/** Web keyframes: 0% .25 → 45% 1 → 100% .25 over 1.8s, staggered. */
const PERIOD_MS = 1800;
const RISE_MS = PERIOD_MS * 0.45;

function wavePath(r: number): string {
  const rad = (SPREAD * Math.PI) / 180;
  const dx = Math.cos(rad) * r;
  const dy = Math.sin(rad) * r;
  const x = COUPLING.x + dx;
  return `M ${x.toFixed(1)} ${(COUPLING.y - dy).toFixed(1)} A ${r} ${r} 0 0 1 ${x.toFixed(1)} ${(COUPLING.y + dy).toFixed(1)}`;
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

/**
 * Web-parity alpha suffixes for the theme's hex colours (the web draws with
 * `token/NN` Tailwind opacities; RN colours are plain hex strings).
 */
const A10 = '1A';
const A20 = '33';
const A25 = '40';
const A50 = '80';
const A70 = 'B3';

export function NfcScanIllustration(): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();

  // One value per ripple; the element opacity animates while strokeOpacity
  // holds the per-arc base — exactly the web's two-layer opacity.
  const pulses = useRef(WAVES.map(() => new Animated.Value(1))).current;
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!cancelled) setReduceMotion(reduced);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      // Same behaviour as the web's reduced-motion rule: the animation stops
      // and the arcs stay VISIBLE at full element opacity.
      pulses.forEach((v) => v.setValue(1));
      return undefined;
    }
    const runs = pulses.map((value, i) => {
      value.setValue(0.25);
      const run = Animated.sequence([
        Animated.delay(WAVES[i]!.delay),
        Animated.loop(
          Animated.sequence([
            Animated.timing(value, {
              toValue: 1,
              duration: RISE_MS,
              easing: Easing.inOut(Easing.ease),
              // SVG props can't ride the native driver.
              useNativeDriver: false,
            }),
            Animated.timing(value, {
              toValue: 0.25,
              duration: PERIOD_MS - RISE_MS,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: false,
            }),
          ]),
        ),
      ]);
      run.start();
      return run;
    });
    return () => runs.forEach((r) => r.stop());
  }, [pulses, reduceMotion]);

  // The picture plays the action out (2026-12-02): the document and the phone
  // come together, the field switches on once they meet, and the phone leans
  // in a little with each pulse. Transforms and opacity only, on the native
  // driver; with reduced motion everything simply stands in place.
  const arrive = useRef(new Animated.Value(0)).current;
  const fieldIn = useRef(new Animated.Value(0)).current;
  const lean = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) {
      arrive.setValue(1);
      fieldIn.setValue(1);
      lean.setValue(0);
      return undefined;
    }
    const intro = Animated.parallel([
      Animated.timing(arrive, { toValue: 1, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(fieldIn, { toValue: 1, duration: 400, delay: 450, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]);
    const breathe = Animated.sequence([
      Animated.delay(700),
      Animated.loop(
        Animated.sequence([
          Animated.timing(lean, { toValue: 1, duration: RISE_MS, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.timing(lean, { toValue: 0, duration: PERIOD_MS - RISE_MS, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        ]),
      ),
    ]);
    intro.start();
    breathe.start();
    return () => {
      intro.stop();
      breathe.stop();
    };
  }, [arrive, fieldIn, lean, reduceMotion]);

  return (
    // Same footprint as the web: full width up to 384 (`max-w-sm`), 320:240.
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('nfc.illustration')}
      style={{ width: '100%', maxWidth: 384, aspectRatio: 320 / 240, alignSelf: 'center' }}
    >
      {/* The document: slides in from the right as the flow opens. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: arrive, transform: [{ translateX: arrive.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }] }]}>
        <Svg width="100%" height="100%" viewBox="0 0 320 240">
            {/* ── The document, tucked BEHIND the phone: portrait, chip, MRZ. ── */}
            <G rotation={4} origin="212, 112">
              <Rect
                x={154}
                y={30}
                width={114}
                height={164}
                rx={12}
                fill={colors.backgroundSecondary}
                stroke={colors.border}
                strokeWidth={1.5}
              />

              {/* Portrait, top-right — an outline glyph floating in its frame. */}
              <Rect
                x={224}
                y={46}
                width={32}
                height={42}
                rx={6}
                fill={`${colors.textDark}${A10}`}
                stroke={colors.border}
                strokeWidth={1.5}
              />
              <G
                stroke={`${colors.textSecondary}${A50}`}
                strokeWidth={1.5}
                strokeLinecap="round"
                fill="none"
              >
                <Circle cx={240} cy={61} r={5.5} />
                <Path d="M231.5 77.5a8.5 8.5 0 0 1 17 0" />
              </G>

              {/* The chip — the familiar card contact pad, centred on the card,
                  below the fan's lowest reach so the arcs can never touch it. */}
              <G stroke={`${colors.textSecondary}${A70}`} strokeWidth={1.5} fill="none">
                <Rect
                  x={200.5}
                  y={133}
                  width={21}
                  height={16}
                  rx={3}
                  fill={`${colors.textDark}${A10}`}
                />
                <Path d="M200.5 138.3h21M200.5 143.7h21M211 138.3v5.4" />
              </G>

              {/* The MRZ, low on the card, running edge to edge behind the phone.
                  Border tone: background texture, not an icon. */}
              <G stroke={colors.border} strokeWidth={2.5} strokeLinecap="round" fill="none">
                <Path d="M170 178h84" strokeDasharray="6 4" />
              </G>
            </G>

        </Svg>
      </Animated.View>
      {/* The phone: comes in from the left to meet it, then leans in with
          each pulse of the field, as a phone held to a chip does. */}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: arrive,
            transform: [
              { translateX: arrive.interpolate({ inputRange: [0, 1], outputRange: [-28, 0] }) },
              { translateX: lean.interpolate({ inputRange: [0, 1], outputRange: [0, 3] }) },
            ],
          },
        ]}
      >
        <Svg width="100%" height="100%" viewBox="0 0 320 240">
            {/* ── The phone, in front, screen toward us — pressed in close. ── */}
            <G x={12}>
              <G rotation={-3} origin="112, 126">
                {/* One opaque body, so the card never ghosts through the glass. */}
                <Rect
                  x={60}
                  y={30}
                  width={104}
                  height={192}
                  rx={24}
                  fill={colors.background}
                  stroke={`${colors.textDark}${A25}`}
                  strokeWidth={1.75}
                />
                <Rect x={99} y={46} width={26} height={8} rx={4} fill={`${colors.textDark}${A20}`} />

                {/* Home indicator — the strongest "this is the front" cue. */}
                <Rect x={97} y={205} width={30} height={3.5} rx={1.75} fill={`${colors.textDark}${A20}`} />
              </G>
            </G>

        </Svg>
      </Animated.View>
      {/* The field, once the two have met. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fieldIn }]}>
        <Svg width="100%" height="100%" viewBox="0 0 320 240">
            {/* ── The field, over both objects. ── */}
            {/* The field falls off with distance — the reason the document has to
                be held CLOSE. Flat concentric steps (no gradients in the flow,
                house rule 2026-08-29). */}
            <Circle cx={COUPLING.x} cy={COUPLING.y} r={4} fill={colors.primary} />
            {WAVES.map((w, i) => (
              <AnimatedPath
                key={w.r}
                d={wavePath(w.r)}
                stroke={colors.primary}
                strokeWidth={2.5}
                strokeLinecap="round"
                fill="none"
                strokeOpacity={w.opacity}
                opacity={pulses[i]!}
              />
            ))}
        </Svg>
      </Animated.View>
    </View>
  );
}
