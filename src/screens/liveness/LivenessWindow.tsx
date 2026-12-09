import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';

import { useTheme } from '../../components/runtime';
import { useText } from '../../i18n/useText';
import { UiPulseLoader } from '../../components/UiPulseLoader';
import { useReduceMotion } from '../../components/StaggerIn';
import type { Size } from '../../lib/livenessCutout';
import type { LivenessPhase } from '../../liveness/types';
import type { DirectionSides } from '../../liveness/livenessState';
import { StyleAbsFill } from './constants';
import { CAPTURED_TICK_MS, CapturedTick } from '../../components/viewfinder/CapturedTick';
import { ShutterFlash } from './ShutterFlash';
import { SideRing } from './SideRing';
import { WindowRing } from './WindowRing';
import { WindowMark } from './WindowMark';

// ---------------------------------------------------------------------------
// The face window of the full-screen camera: its line on the edge and the
// marks that land inside it. The window itself is empty. The camera is behind
// it, full screen, and shows through sharp because the blur leaves this shape
// out (Backdrop).
// ---------------------------------------------------------------------------

/** How long the frame is held after the photo before the step moves on:
 *  the shutter, then the scan, then a breath before the review. */
/** The shutter's flash, then the tick (as a document side shows it), then a
 *  breath: about as long as the scan it replaced (2026-12-02), so the step
 *  takes no longer. */
export const SCAN_HOLD_MS = 150 + CAPTURED_TICK_MS + 100;

const zeroProgress = (): number => 0;

export function LivenessWindow({
  window,
  phase,
  warning,
  loading,
  searching = false,
  getRingTarget,
  segments,
  sides = null,
  windowRef,
  children,
}: {
  window: Size;
  phase: LivenessPhase;
  /** Something is in the way: the line's bed turns red under it. */
  warning: boolean;
  loading: boolean;
  /** No face in the window yet: the line breathes while the camera looks. */
  searching?: boolean;
  getRingTarget: () => number;
  /** Stages of the test: the line is cut into this many parts. */
  segments: number;
  /** Set when the test is head directions: the line is then four sides
   *  (SideRing), one lit for the direction asked, green for each done. */
  sides?: DirectionSides | null;
  /** Measured for the flash, which paints everywhere but here. */
  windowRef: React.RefObject<View | null>;
  /** Drawn inside the window, under its marks and clipped by its shape: the
   *  gesture narrator. */
  children?: React.ReactNode;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const failed = phase === 'failed';
  // Said as the tick shows: the photo is taken, whatever is on screen.
  useEffect(() => {
    if (phase === 'complete') AccessibilityInfo.announceForAccessibility(t('presence.complete.announce'));
  }, [phase, t]);
  const reduceMotion = useReduceMotion();
  const breath = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!searching || warning || reduceMotion) {
      breath.stopAnimation();
      Animated.timing(breath, { toValue: 1, duration: 150, useNativeDriver: true }).start();
      return undefined;
    }
    // Native driver: a JS-driven animation over a live preview stutters.
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, {
          toValue: 0.45,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(breath, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [breath, searching, warning, reduceMotion]);
  // The line's bed in white, as the document camera's lines and the
  // four-sided line's waiting sides (lib/sideRing WAITING); red on a warning.
  const track = warning || failed ? colors.error : loading ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.35)';
  return (
    <View ref={windowRef} collapsable={false} style={{ width: window.width, height: window.height }}>
      <View pointerEvents="none" style={[StyleAbsFill, { borderRadius: window.width / 2, overflow: 'hidden' }]}>
        {/* The Toden mark, as glass the face is seen through. */}
        <WindowMark window={window} />
        {children}
        {loading ? (
          <View
            style={[
              StyleAbsFill,
              { backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
            ]}
          >
            <UiPulseLoader size={64} />
          </View>
        ) : null}

        {/* A step landed, a head direction included: a green wash and a
            tick. The side turning green is not enough by itself to say "done". */}
        {/* The same tick a document side shows (CapturedTick, 2026-12-02):
            it pops in, or fades in for less motion, where this one snapped. */}
        {phase === 'challenge_passed' ? (
          <CapturedTick x={0} y={0} width={window.width} height={window.height} radius={window.width / 2} />
        ) : null}

        {/* The shutter, then the tick a document side shows (user, 2026-12-02):
            the selfie is taken. It replaced a pass of light down the window,
            which looked as if the phone were examining the picture. The tick
            fades in rather than pops when the person asked for less motion. */}
        {phase === 'complete' ? <ShutterFlash /> : null}
        {phase === 'complete' ? (
          <CapturedTick x={0} y={0} width={window.width} height={window.height} radius={window.width / 2} />
        ) : null}
      </View>
      {/* While the face is still being found the line breathes, as the
          document camera's corners do while it looks (2026-12-02): a still,
          dark picture still reads as a camera that is looking. */}
      <Animated.View pointerEvents="none" style={[StyleAbsFill, { opacity: breath }]}>
        {loading ? null : sides ? (
          <SideRing
            window={window}
            asked={phase === 'challenge' ? sides.asked : null}
            done={sides.done}
            directions={sides.directions}
            warning={warning || failed}
          />
        ) : (
          <WindowRing
            // A failed check has no progress to show: only the bed, in red.
            window={window}
            getTarget={failed ? zeroProgress : getRingTarget}
            color={colors.success}
            track={track}
            segments={segments}
          />
        )}
      </Animated.View>
    </View>
  );
}
