import React, { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import Svg, { Defs, Mask, Path, Rect } from 'react-native-svg';

/** The dwell's line, animated between the gate's reports. */
const AnimatedPath = Animated.createAnimatedComponent(Path);

import { useReduceMotion } from '../StaggerIn';
import { successHaptic, tapHaptic } from '../../services/haptics';
import { DocumentGhost, type DocumentSpecimenSubject } from './DocumentGhost';
import { CapturedTick } from './CapturedTick';
import type { DocumentFraming } from '../../capture';
import { GUIDE_WIDTH_FRACTION, guideRect } from '../../capture/documentTurn';
import { dwellAnimation, roundedRectPath, roundedRectPerimeter, type DwellReport } from './guideOutline';

// ---------------------------------------------------------------------------
// The full-screen document guide (redesigned 2026-12-02: "mature, simpler,
// accessible"; the old one swept a glowing line and turned the frame green).
//
// One calm frame: the surround is dimmed so the document is the lit subject,
// and four white corners mark the window. Its states are told by shape and
// motion, never by colour alone:
//
//   searching          the corners breathe, so a still, dark preview still
//                      reads as a camera that is looking (still when the
//                      person has asked for reduced motion)
//   wrongShape/adjust  the corners stop; the instruction above says what to do
//   holding            a white line runs round the frame as the person holds
//                      still: the dwell, drawn where they are already looking
//   ready              the line closes, and the phone taps
//
// The window is exactly guideRect's: the corner gate judges and the crop cuts
// that same rectangle, so the drawing may change but never the geometry.
// ---------------------------------------------------------------------------

/** Share of the screen width the guide occupies (Flutter uses ~88%). */
export { GUIDE_WIDTH_FRACTION };

/** The window's corner radius, and the corner marks' share of its short side. */
const RADIUS = 16;
const CORNER_SHARE = 0.14;
const STROKE = 3;
const WHITE = '#FFFFFF';

/** The surround: dark enough that the document is the lit subject, and darker
 *  once the document is held, so the moment of capture reads as a focus. */
const SCRIM = { open: 0.5, locked: 0.62 } as const;

export function ImmersiveGuide({
  guideAspect,
  primary,
  width,
  height,
  framing,
  progress = 0,
  subject,
  turnFrom = null,
  holding = false,
  captured = false,
  band,
}: {
  guideAspect: number;
  primary: string;
  width: number;
  height: number;
  /** Auto-capture's verdict for the current frame. */
  framing: DocumentFraming;
  /** Auto-capture's dwell, 0 to 1: drawn as the line round the frame. */
  progress?: number;
  /** The ID being captured, for the sample document. */
  subject: DocumentSpecimenSubject;
  /** Set on the side that follows the last with no tap: the sample opens as
   *  that side and turns over in the frame (DocumentGhost). */
  turnFrom?: 'front' | 'back' | null;
  /** The turn-over is still on screen: the sample stays, untimed. */
  holding?: boolean;
  /** For an upright guide: the space it must stay clear of (immersiveBand). */
  band?: { topReserve: number; bottomReserve: number };
  /** The side was just taken: the tick shows in the frame (CapturedTick). */
  captured?: boolean;
}): React.ReactElement {
  const reduceMotion = useReduceMotion();
  const locked = framing === 'holding' || framing === 'ready';
  const searching = framing === 'none';
  const { x: gx, y: gy, width: gw, height: gh } = guideRect(width, height, guideAspect, band);
  const corner = Math.min(gw, gh) * CORNER_SHARE;
  const perimeter = roundedRectPerimeter(gw, gh, RADIUS);
  const dwell = framing === 'ready' ? 1 : locked ? Math.min(Math.max(progress, 0), 1) : 0;

  // The line glides between reports at the rate the dwell is rising
  // (guideOutline.ts dwellAnimation). A JS-driven value: SVG props have no
  // native driver, and one path at 60 fps is cheap.
  const drawn = useRef(new Animated.Value(0)).current;
  const lastReport = useRef<DwellReport | null>(null);
  useEffect(() => {
    const report = { progress: dwell, at: Date.now() };
    const { toValue, duration } = dwellAnimation(lastReport.current, report);
    lastReport.current = report;
    const run = Animated.timing(drawn, {
      toValue,
      duration,
      easing: toValue === 0 ? Easing.in(Easing.quad) : Easing.linear,
      useNativeDriver: false,
    });
    run.start();
    return () => run.stop();
  }, [drawn, dwell]);

  // The corners breathe only while searching. Native driver: it is a pure
  // opacity, and a JS-driven animation over a live preview stutters exactly
  // when the person is trying to hold still.
  const breath = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!searching || reduceMotion) {
      breath.stopAnimation();
      breath.setValue(1);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: 0.45, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(breath, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [breath, searching, reduceMotion]);

  // A light tap as the document is held, a firmer one as the side is taken
  // (with its tick, so a shutter pressed by hand is felt too): the moment does
  // not depend on seeing the frame.
  const lastFraming = useRef(framing);
  useEffect(() => {
    const before = lastFraming.current;
    lastFraming.current = framing;
    if (framing === 'holding' && before !== 'holding' && before !== 'ready') tapHaptic();
  }, [framing]);
  useEffect(() => {
    if (captured) successHaptic();
  }, [captured]);

  const corners = [
    `M${gx},${gy + corner} L${gx},${gy + RADIUS} Q${gx},${gy} ${gx + RADIUS},${gy} L${gx + corner},${gy}`,
    `M${gx + gw - corner},${gy} L${gx + gw - RADIUS},${gy} Q${gx + gw},${gy} ${gx + gw},${gy + RADIUS} L${gx + gw},${gy + corner}`,
    `M${gx + gw},${gy + gh - corner} L${gx + gw},${gy + gh - RADIUS} Q${gx + gw},${gy + gh} ${gx + gw - RADIUS},${gy + gh} L${gx + gw - corner},${gy + gh}`,
    `M${gx + corner},${gy + gh} L${gx + RADIUS},${gy + gh} Q${gx},${gy + gh} ${gx},${gy + gh - RADIUS} L${gx},${gy + gh - corner}`,
  ];

  return (
    <>
      {/* Under the guide, so the corners sit on the sample's edges. Keyed by side
          so the back's sample is a new one, which (after a front with no tap
          between) opens as the front and turns over where it stands. */}
      <DocumentGhost
        key={subject.side}
        x={gx}
        y={gy}
        width={gw}
        height={gh}
        aspect={guideAspect}
        accent={primary}
        subject={subject}
        documentFound={framing !== 'none' && framing !== 'wrongShape'}
        turnFrom={turnFrom}
        holding={holding}
      />
      <Svg pointerEvents="none" style={{ position: 'absolute', inset: 0 }} width={width} height={height}>
        <Defs>
          <Mask id="guideWindow">
            <Rect width={width} height={height} fill="white" />
            <Rect x={gx} y={gy} width={gw} height={gh} rx={RADIUS} fill="black" />
          </Mask>
        </Defs>
        <Rect
          width={width}
          height={height}
          fill={`rgba(0,0,0,${locked ? SCRIM.locked : SCRIM.open})`}
          mask="url(#guideWindow)"
        />
        {/* The dwell: a white line round the frame, from top centre, closing as
            the photo is taken. Hidden at nothing, so no cap shows as a dot. */}
        <AnimatedPath
          d={roundedRectPath(gx, gy, gw, gh, RADIUS)}
          stroke={WHITE}
          strokeWidth={STROKE}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${perimeter} ${perimeter}`}
          strokeDashoffset={drawn.interpolate({ inputRange: [0, 1], outputRange: [perimeter, 0] })}
          opacity={drawn.interpolate({ inputRange: [0, 0.01, 1], outputRange: [0, 1, 1] })}
        />
      </Svg>
      {captured ? <CapturedTick x={gx} y={gy} width={gw} height={gh} radius={RADIUS} /> : null}
      <Animated.View pointerEvents="none" style={{ position: 'absolute', inset: 0, opacity: breath }}>
        <Svg width={width} height={height}>
          {corners.map((d, i) => (
            <Path key={i} d={d} stroke={WHITE} strokeWidth={STROKE} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          ))}
        </Svg>
      </Animated.View>
    </>
  );
}
