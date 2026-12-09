import {
  clampPan,
  clampZoom,
  containSize,
  DISMISS_DISTANCE,
  dismissOpacity,
  DOUBLE_TAP_MS,
  DOUBLE_TAP_SLOP,
  DOUBLE_TAP_ZOOM,
  doubleTapZoom,
  isDoubleTap,
  MAX_ZOOM,
  MIN_ZOOM,
  normalTurns,
  panBounds,
  pinchOf,
  rubberPan,
  rubberZoom,
  shouldDismiss,
  shownSize,
  springConfig,
  stepZoom,
  turnDegrees,
  turnFitScale,
  zoomAbout,
} from '../lib/documentViewerGeometry';

// The document viewer's geometry (components/DocumentViewer.tsx): zoom bounds,
// the refit after a quarter turn, where a zoomed picture may move, and when a
// drag down closes it.

const PHONE_STAGE = { width: 375, height: 560 };
const ID_PHOTO = { width: 1586, height: 1000 };

describe('zoom bounds', () => {
  it('runs from fit to five times, and no further', () => {
    expect(MIN_ZOOM).toBe(1);
    expect(MAX_ZOOM).toBe(5);
    expect(clampZoom(0.4)).toBe(1);
    expect(clampZoom(3)).toBe(3);
    expect(clampZoom(9)).toBe(5);
    expect(clampZoom(Number.NaN)).toBe(1);
  });

  it('gives a little past a bound while pinching, less the further it goes', () => {
    expect(rubberZoom(3)).toBe(3);
    const a = rubberZoom(6);
    const b = rubberZoom(10);
    expect(a).toBeGreaterThan(MAX_ZOOM);
    expect(b).toBeGreaterThan(a);
    // Resisted: well short of where the fingers would have taken it.
    expect(b).toBeLessThan(7);
    expect(rubberZoom(0.5)).toBeLessThan(1);
    expect(rubberZoom(0.5)).toBeGreaterThan(0.5);
  });

  it('steps with + and -, never past the bounds, landing on fit exactly', () => {
    expect(stepZoom(1, 1)).toBeCloseTo(1.6);
    expect(stepZoom(4, 1)).toBe(MAX_ZOOM);
    expect(stepZoom(1.6, -1)).toBe(1);
    expect(stepZoom(1.62, -1)).toBe(1);
    expect(stepZoom(1, -1)).toBe(1);
  });

  it('double tap zooms in at fit and back to fit from anywhere else', () => {
    expect(doubleTapZoom(1)).toBe(DOUBLE_TAP_ZOOM);
    expect(doubleTapZoom(2.5)).toBe(1);
    expect(doubleTapZoom(4.2)).toBe(1);
  });
});

describe('fit and rotation', () => {
  it('contains the photo in the stage', () => {
    const c = containSize(ID_PHOTO, PHONE_STAGE);
    expect(c.width).toBeCloseTo(375);
    expect(c.height).toBeCloseTo(375 / 1.586, 1);
    // Before the photo has reported its size, the stage stands in.
    expect(containSize(null, PHONE_STAGE)).toEqual(PHONE_STAGE);
  });

  it('turns a quarter a press, clockwise, and keeps counting so it never spins back', () => {
    expect(turnDegrees(1)).toBe(90);
    expect(turnDegrees(5)).toBe(450);
    expect(normalTurns(5)).toBe(1);
    expect(normalTurns(-1)).toBe(3);
  });

  it('refits a card stood on its side so it fills the stage it can', () => {
    const c = containSize(ID_PHOTO, PHONE_STAGE);
    expect(turnFitScale(c, PHONE_STAGE, 0)).toBe(1);
    expect(turnFitScale(c, PHONE_STAGE, 2)).toBe(1);
    const k = turnFitScale(c, PHONE_STAGE, 1);
    // Stood up, the card is 236 wide and 375 tall: it grows until it meets the stage.
    const shown = shownSize(c, 1, k);
    expect(shown.width).toBeLessThanOrEqual(PHONE_STAGE.width + 0.01);
    expect(shown.height).toBeLessThanOrEqual(PHONE_STAGE.height + 0.01);
    expect(Math.max(shown.width / PHONE_STAGE.width, shown.height / PHONE_STAGE.height)).toBeCloseTo(1);
    expect(k).toBeGreaterThan(1);
  });
});

describe('moving a zoomed picture', () => {
  it('cannot move at fit, whichever way up', () => {
    const c = containSize(ID_PHOTO, PHONE_STAGE);
    expect(panBounds(shownSize(c, 0, 1), PHONE_STAGE)).toEqual({ x: 0, y: 0 });
    expect(panBounds(shownSize(c, 1, turnFitScale(c, PHONE_STAGE, 1)), PHONE_STAGE)).toEqual({ x: 0, y: 0 });
  });

  it('moves as far as its edges reach the stage’s, and no further', () => {
    const c = containSize(ID_PHOTO, PHONE_STAGE);
    const bounds = panBounds(shownSize(c, 0, 3), PHONE_STAGE);
    expect(bounds.x).toBeCloseTo((375 * 3 - 375) / 2);
    expect(bounds.y).toBeCloseTo(Math.max(0, (c.height * 3 - 560) / 2));
    expect(clampPan({ x: 9999, y: -9999 }, bounds)).toEqual({ x: bounds.x, y: -bounds.y });
  });

  it('gives a little past an edge while held', () => {
    expect(rubberPan(50, 100)).toBe(50);
    expect(rubberPan(140, 100)).toBeCloseTo(114);
    expect(rubberPan(-140, 100)).toBeCloseTo(-114);
  });

  it('keeps the point under the fingers where it is as the zoom changes', () => {
    const focal = { x: 80, y: -40 };
    const pan = { x: 10, y: 20 };
    const next = zoomAbout(pan, focal, 1, 2.5);
    // The picture point under the focal: (focal - pan) / zoom, before and after.
    expect((focal.x - next.x) / 2.5).toBeCloseTo((focal.x - pan.x) / 1);
    expect((focal.y - next.y) / 2.5).toBeCloseTo((focal.y - pan.y) / 1);
  });

  it('reads a pinch as a distance and a midpoint', () => {
    expect(pinchOf({ x: 0, y: 0 }, { x: 30, y: 40 })).toEqual({ distance: 50, centre: { x: 15, y: 20 } });
  });
});

describe('taps and closing', () => {
  it('takes two taps close in time and place as a double tap', () => {
    const first = { time: 1000, x: 100, y: 100 };
    expect(isDoubleTap(null, first)).toBe(false);
    expect(isDoubleTap(first, { time: 1000 + DOUBLE_TAP_MS, x: 110, y: 95 })).toBe(true);
    expect(isDoubleTap(first, { time: 1000 + DOUBLE_TAP_MS + 1, x: 100, y: 100 })).toBe(false);
    expect(isDoubleTap(first, { time: 1100, x: 100 + DOUBLE_TAP_SLOP + 1, y: 100 })).toBe(false);
  });

  it('closes on a long drag down or a flick, not on a nudge', () => {
    expect(shouldDismiss(DISMISS_DISTANCE + 1, 0)).toBe(true);
    expect(shouldDismiss(60, 1.2)).toBe(true);
    expect(shouldDismiss(60, 0.2)).toBe(false);
    expect(shouldDismiss(10, 3)).toBe(false);
    expect(shouldDismiss(-200, 3)).toBe(false);
  });

  it('fades the backdrop as it is dragged, never to nothing', () => {
    expect(dismissOpacity(0, 600)).toBe(1);
    expect(dismissOpacity(300, 600)).toBeCloseTo(0.5);
    expect(dismissOpacity(2000, 600)).toBe(0.35);
  });

  it('describes its springs by settle time and bounce', () => {
    const s = springConfig(400, 1);
    expect(s.stiffness).toBeCloseTo((2 * Math.PI / 0.4) ** 2);
    expect(s.damping).toBeCloseTo((4 * Math.PI) / 0.4);
    // Critically damped: damping = 2·√(stiffness·mass).
    expect(s.damping).toBeCloseTo(2 * Math.sqrt(s.stiffness));
    expect(springConfig(400, 0.8).damping).toBeLessThan(s.damping);
  });
});
