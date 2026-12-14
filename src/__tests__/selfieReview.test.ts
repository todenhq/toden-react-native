import { readFileSync } from 'fs';
import { join } from 'path';

import { windowRect, type Size } from '../lib/livenessCutout';
import {
  faceCentreOnScreen,
  faceShareBox,
  REVIEW_FACE_MAX_FILL,
  reviewPicture,
  sceneFades,
  sceneOnReview,
  standardStillFace,
  stillOnReview,
  uncovered,
  type SelfieScene,
  type ShareBox,
} from '../lib/selfie-review';
import { SELFIE_FACE_CENTRE_Y, SELFIE_FACE_SHARE } from '../lib/selfie-pick';

// ─── The whole still on the selfie review ────────────────────────────────────
//
// The web SDK's lib/selfie-review.test.ts and the Flutter SDK's
// selfie_review_test.dart, on this SDK's phone windows: the face always inside
// the window and at most 0.8 of it, the picture exactly as the camera drew it
// when the face was placed, smaller (never larger) for a face held too close,
// and central where the picture allows.

const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');

/** A phone still, upright. */
const STILL: Size = { width: 1080, height: 1440 };
const SCREENS: Record<string, Size> = {
  phone: { width: 393, height: 852 },
  'small phone': { width: 360, height: 640 },
};
const FACES: Record<string, number> = { placed: 0.6, close: 0.95, 'very close': 1.3 };

/** A face taking `fill` of the window's width when drawn as the camera drew it. */
function faceBox(frame: Size, scene: Size, fill: number, x = 0.5, y = 0.5): ShareBox {
  const cover = Math.max(frame.width / scene.width, frame.height / scene.height);
  const width = (fill * windowRect(frame).width) / (scene.width * cover);
  const height = (width * scene.width * 1.3) / scene.height;
  return { x: x - width / 2, y: y - height / 2, width, height };
}

describe('sceneOnReview', () => {
  for (const [name, frame] of Object.entries(SCREENS)) {
    const window = windowRect(frame);
    for (const [held, share] of Object.entries(FACES)) {
      for (const [cx, cy] of [
        [0.5, 0.5],
        [0.42, 0.56],
      ] as const) {
        it(`keeps the face inside the window on a ${name}, face ${held}, at ${cx},${cy}`, () => {
          const face = faceBox(frame, STILL, share, cx, cy);
          if (face.x < 0 || face.y < 0 || face.x + face.width > 1 || face.y + face.height > 1) return;
          const at = sceneOnReview(STILL, face, frame, window);
          const left = at.x + face.x * at.width;
          const up = at.y + face.y * at.height;
          const wide = face.width * at.width;
          const tall = face.height * at.height;
          expect(wide).toBeLessThanOrEqual(window.width * REVIEW_FACE_MAX_FILL + 0.01);
          expect(tall).toBeLessThanOrEqual(window.height * REVIEW_FACE_MAX_FILL + 0.01);
          expect(left).toBeGreaterThanOrEqual(window.x - 0.01);
          expect(left + wide).toBeLessThanOrEqual(window.x + window.width + 0.01);
          expect(up).toBeGreaterThanOrEqual(window.y - 0.01);
          expect(up + tall).toBeLessThanOrEqual(window.y + window.height + 0.01);
        });
      }
    }

    it(`shows a ${name} as the camera did when the face was placed in the window`, () => {
      const at = sceneOnReview(STILL, faceBox(frame, STILL, FACES.placed!), frame, window);
      const cover = Math.max(frame.width / STILL.width, frame.height / STILL.height);
      expect(at.width).toBeCloseTo(STILL.width * cover, 6);
      expect(uncovered(at, frame)).toEqual({ left: false, right: false, top: false, bottom: false });
    });
  }

  it('makes the picture smaller, never larger, for a face held too close', () => {
    const frame = SCREENS.phone!;
    const window = windowRect(frame);
    const at = sceneOnReview(STILL, faceBox(frame, STILL, 1.3), frame, window);
    const cover = Math.max(frame.width / STILL.width, frame.height / STILL.height);
    expect(at.width).toBeLessThan(STILL.width * cover);
    const gaps = uncovered(at, frame);
    expect(gaps.top && gaps.bottom).toBe(true);
  });

  it('keeps a face that had drifted where the camera had it, not moved to the centre (2026-12-08)', () => {
    const frame = SCREENS.phone!;
    const window = windowRect(frame);
    const face = faceBox(frame, STILL, 0.6, 0.47);
    const at = sceneOnReview(STILL, face, frame, window, 1.19);
    // Drawn where the magnified camera drew it: centred on the screen.
    expect(at.x).toBeCloseTo((frame.width - at.width) / 2, 6);
    expect(at.y).toBeCloseTo((frame.height - at.height) / 2, 6);
  });
});

// ─── "Selfie already taken": one picture, the window a cutout onto it ────────
//
// User report 2026-12-12: coming back to the finished step showed the photo in
// the window over a plain screen, because the still was held by the step and
// died with it. The review draws ONE picture under the blur; the window shows
// the same pixels, so the face in the window is the face round it.

/** A synthetic still (no real image): a frame and a face box in it. */
const SYNTHETIC_SCENE: SelfieScene = {
  uri: 'file:///synthetic/scene.jpg',
  width: 1080,
  height: 1920,
  face: faceShareBox({ centreX: 0.5, centreY: 0.47, width: 0.3 }, 1080, 1920),
};

describe('reviewPicture', () => {
  for (const [name, frame] of Object.entries(SCREENS)) {
    const window = windowRect(frame);
    const windowCentre = { x: window.x + window.width / 2, y: window.y + window.height / 2 };

    it(`draws the scene, not the selfie, when the still is kept, on a ${name}`, () => {
      const picture = reviewPicture({ scene: SYNTHETIC_SCENE, selfieUri: 'file:///synthetic/selfie.jpg', selfieSize: null, frame, window, magnify: 1.19 });
      expect(picture?.uri).toBe(SYNTHETIC_SCENE.uri);
      // The one transform: the same rectangle the scene placement gives, so the
      // backdrop and the window are the same pixels.
      expect(picture?.at).toEqual(sceneOnReview(SYNTHETIC_SCENE, SYNTHETIC_SCENE.face, frame, window, 1.19));
      const face = faceCentreOnScreen(picture!.at, SYNTHETIC_SCENE.face);
      expect(face.x).toBeGreaterThanOrEqual(window.x);
      expect(face.x).toBeLessThanOrEqual(window.x + window.width);
      expect(face.y).toBeGreaterThanOrEqual(window.y);
      expect(face.y).toBeLessThanOrEqual(window.y + window.height);
    });

    it(`falls back on the selfie itself, filling the screen with its face on the window's centre, on a ${name}`, () => {
      const selfie: Size = { width: 720, height: 960 };
      const picture = reviewPicture({ scene: null, selfieUri: 'file:///synthetic/selfie.jpg', selfieSize: selfie, frame, window });
      expect(picture?.uri).toBe('file:///synthetic/selfie.jpg');
      const at = picture!.at;
      const face = faceCentreOnScreen(at, standardStillFace(selfie));
      expect(face.x).toBeCloseTo(windowCentre.x, 6);
      expect(face.y).toBeCloseTo(windowCentre.y, 6);
      // Cover-fit, never larger, and the face never spills over the window.
      const cover = Math.max(frame.width / selfie.width, frame.height / selfie.height);
      expect(at.width).toBeLessThanOrEqual(selfie.width * cover + 1e-6);
      expect(SELFIE_FACE_SHARE * at.width).toBeLessThanOrEqual(window.width * REVIEW_FACE_MAX_FILL + 0.01);
      // A full-screen picture, not a window-sized one.
      expect(at.width).toBeGreaterThan(window.width * 1.5);
      expect(at.width).toBeGreaterThanOrEqual(frame.width - 0.5);
    });
  }

  it('waits for the selfie\'s size rather than guessing a placement', () => {
    const frame = SCREENS.phone!;
    expect(reviewPicture({ scene: null, selfieUri: 'file:///synthetic/selfie.jpg', selfieSize: null, frame, window: windowRect(frame) })).toBeNull();
  });

  it('reads the standard frame\'s face where the cut puts it', () => {
    const face = standardStillFace({ width: 720, height: 960 });
    expect(face.x + face.width / 2).toBeCloseTo(0.5, 9);
    expect(face.y + face.height / 2).toBeCloseTo(SELFIE_FACE_CENTRE_Y, 9);
    expect(face.width).toBeCloseTo(SELFIE_FACE_SHARE, 9);
  });

  it('places a selfie that is a whole still (no face known) the same way, by its own shape', () => {
    const frame = SCREENS.phone!;
    const window = windowRect(frame);
    const still: Size = { width: 1080, height: 1920 };
    const at = stillOnReview(still, frame, window);
    expect(at.width / at.height).toBeCloseTo(still.width / still.height, 9);
    const face = faceCentreOnScreen(at, standardStillFace(still));
    expect(face.y).toBeCloseTo(window.y + window.height / 2, 6);
  });
});

describe('the finished step keeps its scene', () => {
  const step = read('screens/LivenessStep.tsx');
  const store = read('store/verificationStore.ts');
  const picture = read('screens/liveness/ReviewScene.tsx');

  it('holds the still in the store beside the selfie, not in the step', () => {
    expect(step).toContain('useFlowState((s) => s.selfieScene)');
    expect(step).not.toMatch(/useState<\{ forUri: string; scene: SelfieScene \}/);
    expect(store).toMatch(/setSelfieScene\(scene\) \{\s*set\(\{ selfieScene: scene \}\)/);
    // A retake drops it with the selfie.
    expect(store).toMatch(/clearSelfie\(\) \{[\s\S]{0,120}selfieScene: null/);
  });

  it('draws one picture, never the selfie in the window over a plain screen', () => {
    expect(picture).toContain('reviewPicture(');
    expect(picture).not.toContain('borderRadius: window.width / 2');
    expect(picture.match(/<Image\b/g)).toHaveLength(1);
  });
});

describe('faceShareBox', () => {
  it("takes the detectors' face box as about square in pixels, round the detector's centre", () => {
    const box = faceShareBox({ centreX: 0.5, centreY: 0.4, width: 0.3 }, 1080, 1440);
    expect(box.width * 1080).toBeCloseTo(box.height * 1440, 9);
    expect(box.x + box.width / 2).toBeCloseTo(0.5, 9);
    expect(box.y + box.height / 2).toBeCloseTo(0.4, 9);
  });
});

describe('sceneFades', () => {
  const frame = { width: 393, height: 852 };

  it('fades nothing where the picture covers the screen', () => {
    expect(sceneFades({ x: -20, y: 0, width: 640, height: 852 }, frame)).toEqual([]);
  });

  it('fades each edge that stops short, from the background into the picture', () => {
    const fades = sceneFades({ x: 0, y: 100, width: 393, height: 524 }, frame);
    expect(fades.map((f) => f.id)).toEqual(['top', 'bottom']);
    expect(fades[0]).toMatchObject({ box: { x: 0, y: 100, width: 393, height: 56 }, from: { x: 0, y: 0 }, to: { x: 0, y: 1 } });
    expect(fades[1]).toMatchObject({ box: { y: 100 + 524 - 56, height: 56 }, from: { x: 0, y: 1 }, to: { x: 0, y: 0 } });
  });
});

describe('the review screen', () => {
  const review = read('screens/liveness/LivenessReview.tsx');
  const picture = read('screens/liveness/ReviewScene.tsx');
  const backdrop = read('screens/liveness/Backdrop.tsx');
  const stills = read('screens/liveness/useSelfieStills.ts');

  it('shows the still the selfie was cut from, under the camera’s light blur, not a heavy one', () => {
    // Placed by reviewPicture, which draws a kept scene with sceneOnReview.
    expect(picture).toContain('reviewPicture(');
    expect(review).toContain('<ReviewScene scene={scene}');
    expect(backdrop).not.toContain('blurRadius');
    // The review's picture goes where the camera went: under the same blur and tint.
    expect(review).toContain('<CameraBackdrop');
  });

  it('keeps the still only when the selfie was cut from it with a known face', () => {
    expect(stills).toMatch(/cut && face && size\s*\?/);
  });

  it('draws the window’s green line in the window’s own shape', () => {
    expect(review).toContain('windowOutline(window, RIM / 2)');
  });
});

describe('the review’s theme', () => {
  it('is the person’s own, not the camera’s forced light: nothing is left to light', () => {
    expect(read('screens/LivenessStep.tsx')).toMatch(/<OwnTheme>\s*<LivenessReview /);
  });
});
