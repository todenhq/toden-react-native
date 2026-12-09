import { readFileSync } from 'fs';
import { join } from 'path';

import {
  CAMERA_COLOUR,
  CameraColourWatch,
  INITIAL_COLOUR_STATE,
  colourHoldsStart,
  colourTripped,
  enoughLit,
  isLitLuma,
  nextColourState,
  readColour,
  readColourOfRgb,
  sampleRgbColour,
  sampleYuvColour,
  type ColourReading,
  type YuvPlanes,
} from '../liveness/cameraColour';
import { MESSAGES_FIXED_TEXTS } from '../i18n/fixed/messages';

// ─── A camera with no colour is refused before the liveness and a document ───
//
// 2026-12-09: a whole liveness recording came in black and white from an
// infrared camera. The rules are shared, verbatim, with the web and Flutter
// SDKs (cameraColour.vectors.json): a rule that passes here and fails there is
// a rule the SDKs disagree on.

interface Vectors {
  rules: Record<string, number>;
  readings: { name: string; luma: number; chroma: number; expect: ColourReading }[];
  rgb: { name: string; rgb: [number, number, number]; expect: ColourReading }[];
  lit: { name: string; lit: number; total: number; expect: boolean }[];
  sequences: { name: string; readings: ColourReading[]; verdicts: string[]; holds: boolean[]; tripped: boolean[] }[];
}

const vectors = JSON.parse(
  readFileSync(join(__dirname, '../liveness/cameraColour.vectors.json'), 'utf8'),
) as Vectors;

describe('camera colour (shared vectors)', () => {
  it('uses the shared rules', () => {
    expect(CAMERA_COLOUR).toEqual(vectors.rules);
  });

  describe('readColour', () => {
    for (const v of vectors.readings) {
      it(`${v.name} reads as ${v.expect}`, () => {
        expect(readColour(v.luma, v.chroma)).toBe(v.expect);
      });
    }
  });

  describe('readColourOfRgb (the face patch the detector samples)', () => {
    for (const v of vectors.rgb) {
      it(`${v.name} reads as ${v.expect}`, () => {
        expect(readColourOfRgb(v.rgb)).toBe(v.expect);
      });
    }
    it('does not judge a patch that was not sampled', () => {
      expect(readColourOfRgb(undefined)).toBe('unjudged');
      expect(readColourOfRgb([Number.NaN, 1, 1])).toBe('unjudged');
    });
  });

  describe('enoughLit', () => {
    for (const v of vectors.lit) {
      it(`${v.name}: ${v.expect}`, () => {
        expect(enoughLit(v.lit, v.total)).toBe(v.expect);
      });
    }
  });

  it('counts a sample only when it is lit enough to show colour', () => {
    expect(isLitLuma(CAMERA_COLOUR.lumaMin)).toBe(true);
    expect(isLitLuma(CAMERA_COLOUR.lumaMin - 0.1)).toBe(false);
    expect(isLitLuma(CAMERA_COLOUR.lumaMax)).toBe(true);
    expect(isLitLuma(CAMERA_COLOUR.lumaMax + 0.1)).toBe(false);
  });

  describe('the decision', () => {
    for (const seq of vectors.sequences) {
      it(seq.name, () => {
        let state = INITIAL_COLOUR_STATE;
        seq.readings.forEach((reading, i) => {
          const next = nextColourState(state, reading);
          expect([i, next.verdict]).toEqual([i, seq.verdicts[i]]);
          expect([i, colourHoldsStart(next)]).toEqual([i, seq.holds[i]]);
          expect([i, colourTripped(state, next)]).toEqual([i, seq.tripped[i]]);
          state = next;
        });
      });
    }

    it('needs about a second of readings, so one frame never refuses the feed', () => {
      expect(nextColourState(INITIAL_COLOUR_STATE, 'colourless').verdict).not.toBe('no_colour');
      expect(CAMERA_COLOUR.confirmReadings * CAMERA_COLOUR.sampleIntervalMs).toBeGreaterThanOrEqual(1000);
    });
  });
});

describe('CameraColourWatch', () => {
  it('reads at most once per sample interval and says when it trips', () => {
    const watch = new CameraColourWatch();
    const grey = () => 'colourless' as const;
    expect(watch.offer(grey, 0)?.tripped).toBe(false);
    expect(watch.offer(grey, 100)).toBeNull();
    expect(watch.offer(grey, 250)?.tripped).toBe(false);
    expect(watch.offer(grey, 500)?.tripped).toBe(false);
    const fourth = watch.offer(grey, 750);
    expect(fourth?.tripped).toBe(true);
    expect(fourth?.state.verdict).toBe('no_colour');
    expect(watch.offer(grey, 1000)?.tripped).toBe(false);
  });

  it('decides again from nothing after a reset', () => {
    const watch = new CameraColourWatch();
    for (let i = 0; i < 4; i++) watch.offer(() => 'colourless', i * 250);
    expect(watch.state.verdict).toBe('no_colour');
    watch.reset();
    expect(watch.state).toEqual(INITIAL_COLOUR_STATE);
    expect(watch.offer(() => 'colour', 1000)?.state.verdict).toBe('colour');
  });
});

// ─── The document camera's frame sampler ─────────────────────────────────────

const W = 320;
const H = 240;

/** A seeded jitter, like sensor noise. */
function noise(seed: number) {
  let s = seed;
  return (spread: number) => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return Math.round(((s / 2147483648) * 2 - 1) * spread);
  };
}

const clamp = (v: number) => Math.max(0, Math.min(255, v));

/**
 * A synthetic 4:2:0 frame from a full-range colour per pixel. Two planes (U and
 * V interleaved, as the camera's bi-planar format) or three (U and V apart).
 */
function yuvFrame(
  paint: (x: number, y: number) => [number, number, number],
  opts: { jitter: number; chromaJitter: number; planes: 2 | 3; rowPadding?: number },
): YuvPlanes {
  const pad = opts.rowPadding ?? 0;
  const yRow = W + pad;
  const cw = W / 2;
  const ch = H / 2;
  const n = noise(11);
  const y = new Uint8Array(yRow * H);
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const [r, g, b] = paint(px, py);
      y[py * yRow + px] = clamp(Math.round(0.299 * r + 0.587 * g + 0.114 * b) + n(opts.jitter));
    }
  }
  const uv = (cx: number, cy: number): [number, number] => {
    const [r, g, b] = paint(cx * 2, cy * 2);
    const u = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const v = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    return [clamp(Math.round(u) + n(opts.chromaJitter)), clamp(Math.round(v) + n(opts.chromaJitter))];
  };
  if (opts.planes === 2) {
    const cRow = cw * 2 + pad;
    const c1 = new Uint8Array(cRow * ch);
    for (let cy = 0; cy < ch; cy++) {
      for (let cx = 0; cx < cw; cx++) {
        const [u, v] = uv(cx, cy);
        c1[cy * cRow + cx * 2] = u;
        c1[cy * cRow + cx * 2 + 1] = v;
      }
    }
    return { width: W, height: H, y, yRowBytes: yRow, c1, c2: null, cRowBytes: cRow, cPixelBytes: 2, videoRange: false };
  }
  const cRow = cw + pad;
  const c1 = new Uint8Array(cRow * ch);
  const c2 = new Uint8Array(cRow * ch);
  for (let cy = 0; cy < ch; cy++) {
    for (let cx = 0; cx < cw; cx++) {
      const [u, v] = uv(cx, cy);
      c1[cy * cRow + cx] = u;
      c2[cy * cRow + cx] = v;
    }
  }
  return { width: W, height: H, y, yRowBytes: yRow, c1, c2, cRowBytes: cRow, cPixelBytes: 1, videoRange: false };
}

/** An infrared-like picture: a bright even face on a darker room, all grey. */
const infrared = (x: number, y: number): [number, number, number] => {
  const v = x > 100 && x < 220 && y > 40 && y < 200 ? 150 : 70 + Math.round((y / H) * 30);
  return [v, v, v];
};
/** A colour camera in a dim room under a warm, weak bulb: low saturation, low light. */
const dimWarm = (x: number, y: number): [number, number, number] =>
  x > 100 && x < 220 && y > 40 && y < 200 ? [66, 54, 46] : [50, 46, 42];

describe('sampleYuvColour', () => {
  for (const planes of [2, 3] as const) {
    it(`catches an infrared-like grey frame with margin (${planes} planes)`, () => {
      const m = sampleYuvColour(yuvFrame(infrared, { jitter: 6, chromaJitter: 1, planes }))!;
      expect(m.chroma).toBeLessThan(CAMERA_COLOUR.chromaFloor);
      expect(readColour(m.luma, m.chroma)).toBe('colourless');
    });

    it(`never catches a colour camera in dim warm light (${planes} planes)`, () => {
      const m = sampleYuvColour(yuvFrame(dimWarm, { jitter: 4, chromaJitter: 1, planes }))!;
      expect(m.luma).toBeGreaterThanOrEqual(CAMERA_COLOUR.lumaMin);
      expect(m.chroma).toBeGreaterThan(CAMERA_COLOUR.chromaFloor);
      expect(readColour(m.luma, m.chroma)).toBe('colour');
    });
  }

  it('reads past row padding', () => {
    const m = sampleYuvColour(yuvFrame(dimWarm, { jitter: 0, chromaJitter: 0, planes: 2, rowPadding: 64 }))!;
    expect(readColour(m.luma, m.chroma)).toBe('colour');
  });

  it('does not judge a frame too dark to show colour', () => {
    expect(sampleYuvColour(yuvFrame(() => [18, 16, 15], { jitter: 2, chromaJitter: 0, planes: 2 }))).toBeNull();
  });

  it('counts only the lit samples: a grey face in a dark room is still caught', () => {
    const greyFaceInDark = (x: number, y: number): [number, number, number] =>
      x > 80 && x < 240 && y > 40 && y < 200 ? [150, 150, 150] : [12, 12, 12];
    // The dark room's samples carry colour noise, which would lift the mean
    // over the floor if they were counted.
    const m = sampleYuvColour(yuvFrame(greyFaceInDark, { jitter: 2, chromaJitter: 1, planes: 2 }))!;
    expect(m.luma).toBeGreaterThan(140);
    expect(readColour(m.luma, m.chroma)).toBe('colourless');
    const warmFaceInDark = (x: number, y: number): [number, number, number] =>
      x > 80 && x < 240 && y > 40 && y < 200 ? [150, 118, 100] : [12, 12, 12];
    const w = sampleYuvColour(yuvFrame(warmFaceInDark, { jitter: 2, chromaJitter: 1, planes: 3 }))!;
    expect(readColour(w.luma, w.chroma)).toBe('colour');
  });

  it('does not judge a frame whose lit part is too small', () => {
    const tinyLit = (x: number, y: number): [number, number, number] =>
      x > 150 && x < 170 && y > 110 && y < 130 ? [150, 150, 150] : [12, 12, 12];
    expect(sampleYuvColour(yuvFrame(tinyLit, { jitter: 0, chromaJitter: 0, planes: 2 }))).toBeNull();
  });

  it('scales a video-range frame to full range before judging', () => {
    const frame = { ...yuvFrame(() => [128, 128, 128], { jitter: 0, chromaJitter: 0, planes: 2 }), videoRange: true };
    // Video-range black is 16 (full-range 0): nothing lit, nothing judged.
    frame.y.fill(16);
    expect(sampleYuvColour(frame)).toBeNull();
    // Video-range 200 is full-range 214: lit, and grey.
    frame.y.fill(200);
    const m = sampleYuvColour(frame)!;
    expect(m.luma).toBeCloseTo(((200 - 16) * 255) / 219, 6);
    expect(readColour(m.luma, m.chroma)).toBe('colourless');
  });

  it('reads nothing from a layout it does not know, or from empty planes', () => {
    const frame = yuvFrame(infrared, { jitter: 0, chromaJitter: 0, planes: 3 });
    expect(sampleYuvColour({ ...frame, cPixelBytes: 3 })).toBeNull();
    expect(sampleYuvColour({ ...frame, y: new Uint8Array(0) })).toBeNull();
  });
});

describe('sampleRgbColour', () => {
  function rgbFrame(paint: (x: number, y: number) => [number, number, number], order: 'bgra' | 'rgba') {
    const data = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const [r, g, b] = paint(x, y);
        const i = (y * W + x) * 4;
        data[i] = order === 'bgra' ? b : r;
        data[i + 1] = g;
        data[i + 2] = order === 'bgra' ? r : b;
        data[i + 3] = 255;
      }
    }
    return data;
  }

  it('does not judge a dark RGB frame', () => {
    expect(sampleRgbColour(rgbFrame(() => [10, 10, 10], 'bgra'), W, H, W * 4, 'bgra')).toBeNull();
  });

  for (const order of ['bgra', 'rgba'] as const) {
    it(`tells grey from dim warm colour (${order})`, () => {
      const grey = sampleRgbColour(rgbFrame(infrared, order), W, H, W * 4, order)!;
      const warm = sampleRgbColour(rgbFrame(dimWarm, order), W, H, W * 4, order)!;
      expect(readColour(grey.luma, grey.chroma)).toBe('colourless');
      expect(readColour(warm.luma, warm.chroma)).toBe('colour');
    });
  }
});

// ─── Where the check sits ────────────────────────────────────────────────────

const SRC = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

describe('the colour check in the flow', () => {
  it('has its sentence as a fixed text', () => {
    expect(MESSAGES_FIXED_TEXTS['general.camera.noColour']).toBe(
      'Your camera is showing a black and white picture. Turn on a light, or switch to another camera.',
    );
  });

  it('liveness reads the face patch, records the trip and feeds the machine before the face', () => {
    const step = read('screens/LivenessStep.tsx');
    expect(step).toMatch(/offer\(\(\) => readColourOfRgb\(data\.faceRgb\)/);
    expect(step).toMatch(/if \(colour\.tripped\) recordJourneyEvent\('camera_no_colour'\)/);
    expect(step.indexOf('l.setCameraColour(colour.state)')).toBeLessThan(step.indexOf('l.onFace(data);'));
  });

  it('liveness does not leave positioning while the colour holds', () => {
    const hook = read('liveness/useLiveness.ts');
    expect(hook).toMatch(/s\.positionGuidance == null && s\.lightingGuidance == null && !colourHoldRef\.current/);
    expect(hook).toMatch(/lit: s\.lightingGuidance == null && !colourHoldRef\.current/);
  });

  it('the liveness screen shows the sentence in the lighting note, or as the instruction', () => {
    const live = read('screens/liveness/LivenessLive.tsx');
    expect(live).toMatch(/liveness\.noColour \? t\('general\.camera\.noColour'\)/);
  });

  it('the document camera reads the frame before letting it go, and holds both routes', () => {
    const auto = read('capture/useAutoCapture.ts');
    expect(auto.indexOf('readFrameColour(frame)')).toBeLessThan(auto.indexOf('frame.dispose()'));
    expect(auto).toMatch(/optsRef\.current\.colourCheck && colourHoldsStart\(colourWatch\.state\)/);
    expect(auto).toMatch(/shutterBlocked: \(\) => corners\.isBlocked\(\) \|\| colourHolds\(\)/);
    expect(auto).toMatch(/if \(colourHolds\(\)\) \{/);
    expect(auto).toMatch(/recordJourneyEvent\('camera_no_colour'\)/);
    const finder = read('components/CameraViewfinder.tsx');
    expect(finder).toMatch(/auto\.noColour\s*\?\s*t\('general\.camera\.noColour'\)/);
  });
});
