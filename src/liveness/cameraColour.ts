// Is the camera showing colour? A feed with none is refused before the
// liveness starts and before a document is photographed.
//
// Why (2026-12-09): a whole liveness recording came in black and white. It was
// an infrared camera (a face-unlock camera, or night vision in a dark room):
// the skin glows evenly and there is no colour anywhere. Nothing checked
// colour, so it passed, and the checks after it that need colour (the
// screen-flash reflections, the face match against a colour ID) could not
// work. On that feed the mean chroma stayed under 0.8 on every frame, where a
// colour face reads in the tens.
//
// The measure is chroma, the distance of a colour from grey:
// hypot(Cb - 128, Cr - 128) with ITU-R BT.601 Cb and Cr on the 0..255 scale.
// Grey (R = G = B) is 0. Only samples lit enough to show colour (luma
// 40..240) are counted, and a region with too few of them is not judged, as
// Core measures its selfie and recording. The liveness reads the mean colour of the face patch
// the native detector already samples (`faceRgb`), and takes the chroma of
// that colour, which is never more than the mean chroma, so the same floor is
// safe. The document camera samples the frame's own YUV planes in the frame
// worklet (`sampleYuvColour`), where the chroma of each sample is read
// straight off its U and V.
//
// One reading never decides: CONFIRM_READINGS colourless readings in a row
// (about a second) say there is no colour, while one colour reading says there
// is. A frame too dark or too washed out to show colour is not judged at all
// (the lighting notice speaks to it). Mirrors the web SDK's
// lib/camera-colour.ts and Flutter's liveness/camera_colour.dart, all three
// tested against the same cameraColour.vectors.json: change a rule here and in
// both. PURE.

/** The rules, pinned by cameraColour.vectors.json in every SDK. */
export const CAMERA_COLOUR = {
  /**
   * Mean chroma below this is no colour. The same line as Core's selfie and
   * recording checks: the infrared feed read 0.3 to 0.8, colour faces 11 and up.
   */
  chromaFloor: 3,
  /** A sample darker than this is not counted: a colour camera loses its colour in the dark too. */
  lumaMin: 40,
  /** A sample brighter than this is not counted: a washed-out picture is white whatever the camera. */
  lumaMax: 240,
  /** A region with fewer counted samples than this share of its own is too dark (or bright) to judge. */
  minLitShare: 0.2,
  /** Nor one with fewer counted samples than this. */
  minLitSamples: 64,
  /** Colourless readings in a row before the feed is said to have no colour. */
  confirmReadings: 4,
  /** Colour readings in a row before a feed said to have none is believed again. */
  recoverReadings: 2,
  /** How often the feed is read, so CONFIRM_READINGS is about one second. */
  sampleIntervalMs: 250,
} as const;

/** What one reading says. */
export type ColourReading = 'colour' | 'colourless' | 'unjudged';

/** What the readings so far say: not decided yet, colour, or no colour. */
export type ColourVerdict = 'pending' | 'colour' | 'no_colour';

export interface ColourState {
  verdict: ColourVerdict;
  /** Colourless readings in a row. */
  colourless: number;
  /** Colour readings in a row. */
  coloured: number;
}

export const INITIAL_COLOUR_STATE: ColourState = { verdict: 'pending', colourless: 0, coloured: 0 };

/** ITU-R BT.601 luma of one colour, 0..255. */
export function lumaOf(r: number, g: number, b: number): number {
  'worklet';
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** Chroma of one colour: its distance from grey on the BT.601 Cb/Cr plane, 0..~180. */
export function chromaOf(r: number, g: number, b: number): number {
  'worklet';
  const cb = -0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 0.5 * r - 0.418688 * g - 0.081312 * b;
  return Math.sqrt(cb * cb + cr * cr);
}

/** One reading from a mean luma and a chroma. Anything not a real measurement is not judged. */
export function readColour(luma: number, chroma: number): ColourReading {
  if (!Number.isFinite(luma) || !Number.isFinite(chroma) || luma < 0 || chroma < 0) return 'unjudged';
  if (luma < CAMERA_COLOUR.lumaMin || luma > CAMERA_COLOUR.lumaMax) return 'unjudged';
  return chroma < CAMERA_COLOUR.chromaFloor ? 'colourless' : 'colour';
}

/** One reading from a single mean colour (the native detector's face patch). */
export function readColourOfRgb(rgb: readonly [number, number, number] | null | undefined): ColourReading {
  if (!rgb || rgb.some((c) => !Number.isFinite(c) || c < 0)) return 'unjudged';
  return readColour(lumaOf(rgb[0], rgb[1], rgb[2]), chromaOf(rgb[0], rgb[1], rgb[2]));
}

/** Whether a sample of this luma is counted: neither too dark nor washed out to show colour. */
export function isLitLuma(luma: number): boolean {
  'worklet';
  return luma >= CAMERA_COLOUR.lumaMin && luma <= CAMERA_COLOUR.lumaMax;
}

/** Whether enough of a region's samples were counted to judge it. */
export function enoughLit(lit: number, total: number): boolean {
  'worklet';
  return lit >= CAMERA_COLOUR.minLitSamples && lit >= total * CAMERA_COLOUR.minLitShare;
}

/** The state after one more reading. */
export function nextColourState(state: ColourState, reading: ColourReading): ColourState {
  if (reading === 'unjudged') return state;
  if (reading === 'colour') {
    const coloured = state.coloured + 1;
    const stillNone = state.verdict === 'no_colour' && coloured < CAMERA_COLOUR.recoverReadings;
    return { verdict: stillNone ? 'no_colour' : 'colour', colourless: 0, coloured };
  }
  const colourless = state.colourless + 1;
  const verdict = colourless >= CAMERA_COLOUR.confirmReadings ? 'no_colour' : state.verdict;
  return { verdict, colourless, coloured: 0 };
}

/**
 * Whether the liveness (or a document photo) must wait. It waits while the
 * feed has no colour, and while a first colourless reading has not yet been
 * answered either way, so the liveness can never start in the second it
 * takes to decide. A colour feed's stray grey frame does not hold it.
 */
export function colourHoldsStart(state: ColourState): boolean {
  return state.verdict === 'no_colour' || (state.verdict === 'pending' && state.colourless > 0);
}

/** Whether this reading turned the verdict to no colour: the moment to tell the journey. */
export function colourTripped(before: ColourState, after: ColourState): boolean {
  return before.verdict !== 'no_colour' && after.verdict === 'no_colour';
}

/**
 * The colour state of one camera, read at most once per sampleIntervalMs.
 * `offer` returns null when the reading was throttled away, else the new
 * state and whether it just turned to no colour.
 */
export class CameraColourWatch {
  private current: ColourState = INITIAL_COLOUR_STATE;
  private lastAt = -Infinity;

  get state(): ColourState {
    return this.current;
  }

  offer(read: () => ColourReading, now: number): { state: ColourState; tripped: boolean } | null {
    if (now - this.lastAt < CAMERA_COLOUR.sampleIntervalMs) return null;
    this.lastAt = now;
    const before = this.current;
    this.current = nextColourState(before, read());
    return { state: this.current, tripped: colourTripped(before, this.current) };
  }

  /** A new camera, or a retry: decide again from nothing. */
  reset(): void {
    this.current = INITIAL_COLOUR_STATE;
    this.lastAt = -Infinity;
  }
}

/** The colour of a frame from its planes: a mean luma and mean chroma, 0..255 full range. */
export interface FrameColour {
  luma: number;
  chroma: number;
}

/** A 4:2:0 frame's planes as bytes. `c2` is null when U and V are interleaved in `c1`. */
export interface YuvPlanes {
  width: number;
  height: number;
  y: Uint8Array;
  yRowBytes: number;
  c1: Uint8Array;
  c2: Uint8Array | null;
  cRowBytes: number;
  /** Bytes from one chroma sample to the next along a row: 2 when interleaved, else 1 or 2. */
  cPixelBytes: number;
  /** Video range (Y 16..235, UV 16..240), scaled to full range before judging. */
  videoRange: boolean;
}

/** Samples across each axis: a sparse grid is plenty to tell grey from colour. */
const GRID_X = 24;
const GRID_Y = 16;
/** Left out at each edge: the lens's corners shade and tint. */
const GRID_MARGIN = 0.05;

/**
 * WORKLET + PURE. The mean luma and mean per-sample chroma of a 4:2:0 frame,
 * read on a sparse grid, counting only the samples lit enough to show colour
 * (isLitLuma), as Core measures. The chroma of a sample is
 * hypot(U - 128, V - 128), which needs no knowledge of which byte is U and
 * which V. Null when nothing could be read or too few samples were lit.
 */
export function sampleYuvColour(p: YuvPlanes): FrameColour | null {
  'worklet';
  if (p.width < 2 || p.height < 2 || p.cPixelBytes < 1 || p.cPixelBytes > 2) return null;
  let luma = 0;
  let chroma = 0;
  let lit = 0;
  let total = 0;
  for (let gy = 0; gy < GRID_Y; gy++) {
    const fy = GRID_MARGIN + (1 - 2 * GRID_MARGIN) * ((gy + 0.5) / GRID_Y);
    const y = Math.min(p.height - 1, Math.floor(fy * p.height));
    for (let gx = 0; gx < GRID_X; gx++) {
      const fx = GRID_MARGIN + (1 - 2 * GRID_MARGIN) * ((gx + 0.5) / GRID_X);
      const x = Math.min(p.width - 1, Math.floor(fx * p.width));
      const yi = y * p.yRowBytes + x;
      const ci = (y >> 1) * p.cRowBytes + (x >> 1) * p.cPixelBytes;
      // Out of the buffer reads undefined: that sample is skipped.
      const yv = p.y[yi];
      const u = p.c1[ci];
      const v = p.c2 ? p.c2[ci] : p.c1[ci + 1];
      if (yv === undefined || u === undefined || v === undefined) continue;
      total++;
      // Video range (Y 16..235, UV 16..240) is judged on the full-range scale.
      const l = p.videoRange ? ((yv - 16) * 255) / 219 : yv;
      if (!isLitLuma(l)) continue;
      const du = u - 128;
      const dv = v - 128;
      const c = Math.sqrt(du * du + dv * dv);
      luma += l;
      chroma += p.videoRange ? (c * 255) / 224 : c;
      lit++;
    }
  }
  if (!enoughLit(lit, total)) return null;
  return { luma: luma / lit, chroma: chroma / lit };
}

/**
 * WORKLET + PURE. The mean luma and mean per-pixel chroma of a 4-byte-per-pixel
 * frame (`bgra` or `rgba`), on the same sparse grid, counting only lit samples.
 */
export function sampleRgbColour(
  data: Uint8Array,
  width: number,
  height: number,
  rowBytes: number,
  order: 'bgra' | 'rgba',
): FrameColour | null {
  'worklet';
  if (width < 1 || height < 1) return null;
  let luma = 0;
  let chroma = 0;
  let lit = 0;
  let total = 0;
  for (let gy = 0; gy < GRID_Y; gy++) {
    const y = Math.min(height - 1, Math.floor((GRID_MARGIN + (1 - 2 * GRID_MARGIN) * ((gy + 0.5) / GRID_Y)) * height));
    for (let gx = 0; gx < GRID_X; gx++) {
      const x = Math.min(width - 1, Math.floor((GRID_MARGIN + (1 - 2 * GRID_MARGIN) * ((gx + 0.5) / GRID_X)) * width));
      const i = y * rowBytes + x * 4;
      const r = order === 'bgra' ? data[i + 2] : data[i];
      const g = data[i + 1];
      const b = order === 'bgra' ? data[i] : data[i + 2];
      // Out of the buffer reads undefined: that sample is skipped.
      if (r === undefined || g === undefined || b === undefined) continue;
      total++;
      const l = lumaOf(r, g, b);
      if (!isLitLuma(l)) continue;
      luma += l;
      chroma += chromaOf(r, g, b);
      lit++;
    }
  }
  return enoughLit(lit, total) ? { luma: luma / lit, chroma: chroma / lit } : null;
}
