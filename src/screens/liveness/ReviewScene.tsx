import React, { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect as SvgRect, Stop } from 'react-native-svg';

import { LIVENESS_PREVIEW_MAGNIFY, LIVENESS_SCRIM, type Rect, type Size } from '../../lib/livenessCutout';
import { SELFIE_ASPECT } from '../../lib/selfie-pick';
import { reviewPicture, sceneFades, type SelfieScene } from '../../lib/selfie-review';
import { imageSize } from '../../services/mediaCompress';
import { StyleAbsFill } from './constants';

// ---------------------------------------------------------------------------
// The selfie review's picture, which goes where the camera went (under the
// same light blur and tint, screens/liveness/Backdrop's CameraBackdrop). ONE
// picture: the window is a cutout onto it, never a second image.
//
// With the still the selfie was cut from: the still drawn as the camera drew
// it, moved so the face sits in the window and made smaller only if the face
// would spill over it (lib/selfie-review.ts). No mirror: the still was
// captured mirrored already.
//
// Without it (no face was known, or the still is gone): the selfie itself,
// cover-fit to the screen with its face on the window's centre
// (stillOnReview). It used to be drawn in the window only, over a plain
// screen (user report 2026-12-12, "the image is not full").
//
// An edge the picture no longer reaches fades into the camera's black, as on
// the web SDK (ReviewView `sceneStyle`, ImmersiveFrame's black floor) and the
// Flutter SDK (screens/liveness_review_scene.dart).
// ---------------------------------------------------------------------------

/** A standard selfie's shape, until the photo's own size is read. */
const STANDARD_STILL: Size = { width: 3, height: 3 / SELFIE_ASPECT };

/** The photo's size in pixels; the standard selfie's shape if it cannot be read. Null while it is read. */
function useStillSize(uri: string, wanted: boolean): Size | null {
  const [size, setSize] = useState<{ uri: string; size: Size } | null>(null);
  useEffect(() => {
    if (!wanted) return undefined;
    let live = true;
    imageSize(uri)
      .then((s) => (s.width > 0 && s.height > 0 ? s : STANDARD_STILL))
      .catch(() => STANDARD_STILL)
      .then((s) => {
        if (live) setSize({ uri, size: s });
      });
    return () => {
      live = false;
    };
  }, [uri, wanted]);
  return size?.uri === uri ? size.size : null;
}

export function ReviewScene({
  scene,
  uri,
  frame,
  window,
}: {
  scene: SelfieScene | null;
  /** The selfie itself, filling the screen when there is no scene. */
  uri: string;
  frame: Size;
  window: Rect;
}): React.ReactElement {
  const stillSize = useStillSize(uri, !scene);
  // As large as the live camera was drawn, so the face looks as it did.
  const picture = reviewPicture({ scene, selfieUri: uri, selfieSize: stillSize, frame, window, magnify: LIVENESS_PREVIEW_MAGNIFY });
  if (!picture) return <View style={[StyleAbsFill, { backgroundColor: LIVENESS_SCRIM }]} />;
  const { at } = picture;
  const fades = sceneFades(at, frame);
  return (
    <View style={[StyleAbsFill, { backgroundColor: LIVENESS_SCRIM, overflow: 'hidden' }]}>
      <Image
        source={{ uri: picture.uri }}
        resizeMode="stretch"
        accessibilityIgnoresInvertColors
        style={{ position: 'absolute', left: at.x, top: at.y, width: at.width, height: at.height }}
      />
      {fades.length > 0 ? (
        <Svg width={frame.width} height={frame.height} style={StyleAbsFill}>
          <Defs>
            {fades.map((f) => (
              <LinearGradient key={f.id} id={`review-fade-${f.id}`} x1={f.from.x} y1={f.from.y} x2={f.to.x} y2={f.to.y}>
                <Stop offset="0" stopColor={LIVENESS_SCRIM} stopOpacity={1} />
                <Stop offset="1" stopColor={LIVENESS_SCRIM} stopOpacity={0} />
              </LinearGradient>
            ))}
          </Defs>
          {fades.map((f) => (
            <SvgRect
              key={f.id}
              x={f.box.x}
              y={f.box.y}
              width={f.box.width}
              height={f.box.height}
              fill={`url(#review-fade-${f.id})`}
            />
          ))}
        </Svg>
      ) : null}
    </View>
  );
}
