import type { Frame } from 'react-native-vision-camera';

import { sampleRgbColour, sampleYuvColour, type FrameColour } from '../liveness/cameraColour';

// ---------------------------------------------------------------------------
// The document camera's colour reading, taken in the frame worklet from the
// frame's own bytes (liveness/cameraColour.ts says why a feed with no colour
// is refused). Only formats whose layout is known are read: 8-bit 4:2:0 YUV
// (two planes, U and V interleaved, or three planes) and 8-bit BGRA or RGBA.
// Anything else, a GPU-only frame, or any error reads as null, which is never
// judged, so this can only ever fail open.
// ---------------------------------------------------------------------------

/** WORKLET. The colour of a camera frame, or null when it cannot be read. */
export function readFrameColour(frame: Frame): FrameColour | null {
  'worklet';
  try {
    if (!frame.isValid) return null;
    const format = frame.pixelFormat;
    if (format === 'yuv-420-8-bit-video' || format === 'yuv-420-8-bit-full') {
      if (!frame.isPlanar) return null;
      const planes = frame.getPlanes();
      const yPlane = planes[0];
      const c1Plane = planes[1];
      if (!yPlane || !c1Plane) return null;
      const c2Plane = planes[2] ?? null;
      // Two planes: U and V side by side, two bytes per sample. Three planes:
      // the bytes per sample follow from the row length (1, or 2 where U and V
      // share one buffer); a row longer than that is padding.
      const cPixelBytes = c2Plane ? Math.floor(c1Plane.bytesPerRow / Math.max(1, c1Plane.width)) : 2;
      return sampleYuvColour({
        width: frame.width,
        height: frame.height,
        y: new Uint8Array(yPlane.getPixelBuffer()),
        yRowBytes: yPlane.bytesPerRow,
        c1: new Uint8Array(c1Plane.getPixelBuffer()),
        c2: c2Plane ? new Uint8Array(c2Plane.getPixelBuffer()) : null,
        cRowBytes: c1Plane.bytesPerRow,
        cPixelBytes,
        videoRange: format === 'yuv-420-8-bit-video',
      });
    }
    if (format === 'rgb-bgra-8-bit' || format === 'rgb-rgba-8-bit') {
      if (frame.isPlanar) return null;
      return sampleRgbColour(
        new Uint8Array(frame.getPixelBuffer()),
        frame.width,
        frame.height,
        frame.bytesPerRow,
        format === 'rgb-bgra-8-bit' ? 'bgra' : 'rgba',
      );
    }
    return null;
  } catch {
    return null;
  }
}
