// ---------------------------------------------------------------------------
// The document viewer's geometry: how far it zooms, where a zoomed picture may
// be moved to, how a quarter turn refits it, and when a drag down closes it.
//
// The picture is drawn contained in the stage (resizeMode contain), then
// moved, scaled and turned by one transform: [translate, scale, rotate], so the
// turn is about the picture's centre and the move is in screen points. The
// scale is the zoom times the turn's own refit, so "fit" is zoom 1 whichever
// way up the picture is. View only: nothing here changes the stored photo.
//
// Pure, so every bound is pinned by a test (__tests__/documentViewerGeometry).
// ---------------------------------------------------------------------------

export interface Size {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Fit to the stage. */
export const MIN_ZOOM = 1;
/** Close enough to read a document's smallest print, and no further. */
export const MAX_ZOOM = 5;
/** Where a double tap at fit zooms to. */
export const DOUBLE_TAP_ZOOM = 2.5;
/** One press of + or -. */
export const ZOOM_STEP = 1.6;
/** Two taps this close in time and place are a double tap. */
export const DOUBLE_TAP_MS = 280;
export const DOUBLE_TAP_SLOP = 32;
/** A drag down this far, or flicked this fast (points per ms), closes the viewer. */
export const DISMISS_DISTANCE = 120;
export const DISMISS_VELOCITY = 0.8;
/** Past a bound, a finger moves the picture this share of the distance (rubber band). */
export const RUBBER_BAND = 0.35;
/** A quarter turn on screen, as the cropper's Rotate turns. */
export const TURN_MS = 280;

/** A zoom kept inside [MIN_ZOOM, MAX_ZOOM]. */
export function clampZoom(zoom: number, min = MIN_ZOOM, max = MAX_ZOOM): number {
  if (!Number.isFinite(zoom)) return min;
  return Math.min(max, Math.max(min, zoom));
}

/** While pinching past a bound: the zoom gives, less and less, instead of stopping dead. */
export function rubberZoom(zoom: number, min = MIN_ZOOM, max = MAX_ZOOM): number {
  if (zoom > max) return max * (1 + Math.log(zoom / max) * RUBBER_BAND);
  if (zoom < min) return min * (1 - Math.log(min / Math.max(zoom, 1e-3)) * RUBBER_BAND * 0.5);
  return zoom;
}

/** The picture's size contained in the stage, unturned. */
export function containSize(image: Size | null, stage: Size): Size {
  if (!image || image.width <= 0 || image.height <= 0 || stage.width <= 0 || stage.height <= 0) {
    return { width: Math.max(0, stage.width), height: Math.max(0, stage.height) };
  }
  const k = Math.min(stage.width / image.width, stage.height / image.height);
  return { width: image.width * k, height: image.height * k };
}

/** Quarter turns brought into 0..3, for any count (the turn's own count keeps rising, so it never spins back). */
export function normalTurns(turns: number): 0 | 1 | 2 | 3 {
  return ((((Math.round(turns) % 4) + 4) % 4) as 0 | 1 | 2 | 3);
}

/** The turn in degrees, clockwise: a quarter a press. */
export function turnDegrees(turns: number): number {
  return Math.round(turns) * 90;
}

/**
 * The extra scale a turn needs so the turned picture fits the stage: 1 the
 * right way up or upside down; for a quarter turn, the contained picture
 * stood on its side and fitted again.
 */
export function turnFitScale(contained: Size, stage: Size, turns: number): number {
  if (normalTurns(turns) % 2 === 0) return 1;
  if (contained.width <= 0 || contained.height <= 0) return 1;
  return Math.min(stage.width / contained.height, stage.height / contained.width);
}

/** The picture's size on screen, turned and scaled by [scale] (the zoom times the turn's refit). */
export function shownSize(contained: Size, turns: number, scale: number): Size {
  const sideways = normalTurns(turns) % 2 === 1;
  const w = sideways ? contained.height : contained.width;
  const h = sideways ? contained.width : contained.height;
  return { width: w * scale, height: h * scale };
}

/** How far the picture may move each way from the centre: none while it fits, up to its edges when it is bigger. */
export function panBounds(shown: Size, stage: Size): Point {
  return {
    x: Math.max(0, (shown.width - stage.width) / 2),
    y: Math.max(0, (shown.height - stage.height) / 2),
  };
}

/** A move kept inside the bounds. */
export function clampPan(pan: Point, bounds: Point): Point {
  return {
    x: Math.min(bounds.x, Math.max(-bounds.x, pan.x)),
    y: Math.min(bounds.y, Math.max(-bounds.y, pan.y)),
  };
}

/** A move past a bound gives a little, so the edge is felt rather than hit. */
export function rubberPan(value: number, bound: number): number {
  if (value > bound) return bound + (value - bound) * RUBBER_BAND;
  if (value < -bound) return -bound + (value + bound) * RUBBER_BAND;
  return value;
}

/**
 * The move that keeps the point under the fingers (or the tap) where it is
 * while the zoom goes from [from] to [to]. [focal] is measured from the
 * stage's centre, as the move is.
 */
export function zoomAbout(pan: Point, focal: Point, from: number, to: number): Point {
  if (from <= 0) return pan;
  const k = to / from;
  return { x: focal.x - (focal.x - pan.x) * k, y: focal.y - (focal.y - pan.y) * k };
}

/** A double tap zooms in at fit, and back to fit from anywhere else. */
export function doubleTapZoom(zoom: number): number {
  return zoom > MIN_ZOOM + 0.01 ? MIN_ZOOM : DOUBLE_TAP_ZOOM;
}

/** One press of + or -: a step, never past the bounds. */
export function stepZoom(zoom: number, direction: 1 | -1): number {
  const next = direction > 0 ? zoom * ZOOM_STEP : zoom / ZOOM_STEP;
  // Close enough to fit is fit, so the - button lands on it exactly.
  return clampZoom(Math.abs(next - MIN_ZOOM) < 0.05 ? MIN_ZOOM : next);
}

/** Whether a second tap at [at] makes a double tap with the one before it. */
export function isDoubleTap(previous: { time: number; x: number; y: number } | null, at: { time: number; x: number; y: number }): boolean {
  if (!previous) return false;
  return at.time - previous.time <= DOUBLE_TAP_MS && Math.hypot(at.x - previous.x, at.y - previous.y) <= DOUBLE_TAP_SLOP;
}

/** Whether a drag down that ended at [dy] points, moving at [vy] points per ms, closes the viewer. */
export function shouldDismiss(dy: number, vy: number): boolean {
  return dy > DISMISS_DISTANCE || (dy > 24 && vy > DISMISS_VELOCITY);
}

/** How faded the viewer's backdrop is while dragged down [dy] points on a stage [height] tall: 1 at rest. */
export function dismissOpacity(dy: number, height: number): number {
  if (height <= 0) return 1;
  return Math.max(0.35, 1 - Math.max(0, dy) / height);
}

/**
 * A spring described as a designer does, by how long it takes to settle and
 * how much it bounces (1: none), in the stiffness and damping React Native's
 * Animated.spring takes, for a mass of 1:
 *   stiffness = (2π / duration)²,  damping = 4π · dampingRatio / duration.
 */
export function springConfig(durationMs: number, dampingRatio: number): { stiffness: number; damping: number; mass: 1 } {
  const seconds = Math.max(durationMs, 1) / 1000;
  return {
    stiffness: (2 * Math.PI / seconds) ** 2,
    damping: (4 * Math.PI * dampingRatio) / seconds,
    mass: 1,
  };
}

/** A finger let go of a zoom or a move: settles in 400 ms, without bouncing. */
export const SETTLE_SPRING = springConfig(400, 1);
/** A drag down that did not close the viewer: back, with a little give. */
export const RETURN_SPRING = springConfig(400, 0.8);
/** The + and - buttons, a double tap, Fit: a zoom with no finger on it. */
export const ZOOM_MS = 240;
/** Closing by a drag: the picture carries on down as the backdrop fades. */
export const DISMISS_MS = 200;

/** The distance between two touches, and their midpoint. */
export function pinchOf(a: Point, b: Point): { distance: number; centre: Point } {
  return { distance: Math.hypot(a.x - b.x, a.y - b.y), centre: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
}
