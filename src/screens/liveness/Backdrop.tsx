import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { BackdropBlur, backdropBlurSupported } from '../../components/BackdropBlur';
import { useTheme } from '../../components/runtime';
import { useReduceMotion } from '../../components/StaggerIn';
import {
  LIVENESS_DIM_ROOM_TINT,
  LIVENESS_FLAT_TINT,
  LIVENESS_SCRIM,
  LIVENESS_TINT,
  surroundPath,
  type Rect,
  type Size,
} from '../../lib/livenessCutout';
import { StyleAbsFill } from './constants';

// ---------------------------------------------------------------------------
// What fills the full-screen liveness camera: the camera itself, edge to edge,
// sharp inside the face window and blurred everywhere around it, under a tint
// of the flow's background colour.
//
// Three layers, bottom to top:
//
//   the camera        full screen, cover-fit
//   the blur          the SDK's native view, with the window left out of it
//   the tint          the background colour, painted through the same shape
//
// On a phone that cannot blur (Android before 12) the blur is not mounted and
// the tint is heavier, which is the Flutter SDK's own fallback.
// ---------------------------------------------------------------------------

/** Where the camera on this screen has to be a TextureView (Android, when it
 *  is being blurred). Elsewhere the default surface is the faster one. */
export const backdropNeedsTexture = backdropBlurSupported;

function Tint({
  frame,
  window,
  opacity,
  colour,
}: {
  frame: Size;
  window: Rect;
  opacity: number;
  colour: string;
}): React.ReactElement {
  const reduceMotion = useReduceMotion();
  const shown = useRef(new Animated.Value(opacity)).current;
  useEffect(() => {
    Animated.timing(shown, {
      toValue: opacity,
      duration: reduceMotion ? 0 : 400,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [opacity, shown, reduceMotion]);
  return (
    <Animated.View pointerEvents="none" style={[StyleAbsFill, { opacity: shown }]}>
      <Svg width={frame.width} height={frame.height}>
        <Path d={surroundPath(frame, window)} fill={colour} fillRule="evenodd" />
      </Svg>
    </Animated.View>
  );
}

/** The backdrop's own direction, whatever the flow's language. */
const BACKDROP_DIRECTION = { direction: 'ltr' } as const;

export function CameraBackdrop({
  camera,
  frame,
  window,
  dimRoom,
}: {
  /** The live preview, filling whatever box it is given. */
  camera: React.ReactNode;
  frame: Size;
  /** Null until the frame has been measured. */
  window: Rect | null;
  /** The room has read as dark: more of the screen goes to the background. */
  dimRoom: boolean;
}): React.ReactElement {
  const { mode, colors } = useTheme();
  // Black, as the document camera's surround; the flow's light background
  // only in a dark room, where it lights the face.
  const colour = dimRoom ? colors.background : LIVENESS_SCRIM;
  const tint = dimRoom
    ? LIVENESS_DIM_ROOM_TINT
    : backdropBlurSupported
      ? LIVENESS_TINT
      : LIVENESS_FLAT_TINT;
  return (
    // Always left to right: the camera picture and its centred window have no
    // reading direction, and on Android the native blur crashed the app as
    // soon as the flow was laid out right to left around it (Arabic, 2026-12-08).
    <View pointerEvents="none" style={[StyleAbsFill, BACKDROP_DIRECTION]} collapsable={false}>
      {/* The blur's two rules (components/BackdropBlur): this view comes just
          before it, and holds one child that is never swapped. The camera
          comes and goes INSIDE that child. */}
      <View style={StyleAbsFill} collapsable={false}>
        <View style={StyleAbsFill} collapsable={false}>
          {camera}
        </View>
      </View>
      {backdropBlurSupported && window ? (
        <BackdropBlur style={StyleAbsFill} window={window} dark={mode === 'dark'} />
      ) : null}
      {window ? <Tint frame={frame} window={window} opacity={tint} colour={colour} /> : null}
    </View>
  );
}
