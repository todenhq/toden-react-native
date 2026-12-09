// Making a recorded clip fit to upload, without React Native, so the choices
// are tested on their own (__tests__/videoShrink.test.ts). services/mediaCompress
// runs it with the native transcoder.
//
// Core sends a passed verification to review when a document side was scanned
// with the camera and no recording of it arrived, so a clip that is dropped
// costs an honest applicant a manual review. A clip is therefore dropped only
// when nothing that fits Core's upload limit could be made of it:
//
//   1. A clip already under the target is sent as it is, untouched.
//   2. Otherwise each transcode step is tried in turn, smaller each time, and
//      the first result under the target is sent. A step that succeeds but is
//      still over the target goes on to the next step; it used to be sent as
//      it was and refused by the size check, with no smaller try.
//   3. When no step reached the target, the smallest result that fits Core's
//      limit is sent, the original included.

/** One transcode setting: longest edge in px, video bitrate, and whether the sound is left out. */
export interface VideoTranscodeStep {
  maxSize: number;
  bitrate: number;
  stripAudio: boolean;
}

export interface VideoShrinkLimits {
  /** The size a clip is brought under when it can be: small enough for a phone hotspot. */
  targetBytes: number;
  /** The largest file Core's upload takes; nothing bigger is ever sent. */
  maxBytes: number;
  /** A file smaller than this is no recording (a broken or empty transcode). */
  minBytes: number;
  /** Tried in order, each smaller than the one before. */
  steps: readonly VideoTranscodeStep[];
  /** The time all the transcodes of one clip may take together. */
  budgetMs: number;
}

export interface VideoShrinkDeps {
  /** A file's size in bytes; null when it cannot be read. */
  sizeOf: (uri: string) => number | null;
  /** Transcode [uri] with [step]; rejects on failure and once [timeoutMs] has passed. */
  transcode: (uri: string, step: VideoTranscodeStep, timeoutMs: number) => Promise<string>;
  /** Deletes a transcoded file that will not be sent. Never called on the original. */
  discard: (uri: string) => void;
  now: () => number;
}

export interface ShrunkVideo {
  uri: string;
  bytes: number;
  /** Whether the file is a transcode, or the recording as it was. */
  transcoded: boolean;
}

/** The file to upload for the recording at [uri], or null when none fits Core's limit. */
export async function shrinkVideo(uri: string, deps: VideoShrinkDeps, limits: VideoShrinkLimits): Promise<ShrunkVideo | null> {
  const originalBytes = deps.sizeOf(uri);
  if (originalBytes === 0) return null;
  const original = originalBytes !== null && originalBytes >= limits.minBytes ? { uri, bytes: originalBytes, transcoded: false } : null;
  if (original && original.bytes <= limits.targetBytes) return original;

  const started = deps.now();
  let best: ShrunkVideo | null = null;
  for (const step of limits.steps) {
    const left = limits.budgetMs - (deps.now() - started);
    if (left <= 0) break;
    let out: string;
    try {
      out = await deps.transcode(uri, step, left);
    } catch {
      continue; // a failed or timed-out step: the next, smaller one may still work
    }
    if (out === uri) {
      // The transcoder handed the input back untouched: it is the original.
      continue;
    }
    const bytes = deps.sizeOf(out);
    if (bytes === null || bytes < limits.minBytes) {
      deps.discard(out);
      continue;
    }
    if (bytes <= limits.targetBytes) {
      if (best) deps.discard(best.uri);
      return { uri: out, bytes, transcoded: true };
    }
    if (!best || bytes < best.bytes) {
      if (best) deps.discard(best.uri);
      best = { uri: out, bytes, transcoded: true };
    } else {
      deps.discard(out);
    }
  }

  const fits = [best, original].filter((v): v is ShrunkVideo => v !== null && v.bytes <= limits.maxBytes);
  const chosen = fits.sort((a, b) => a.bytes - b.bytes)[0] ?? null;
  if (best && chosen !== best) deps.discard(best.uri);
  return chosen;
}

/**
 * Runs one task at a time, in the order they were given. The transcoder runs
 * one clip at a time: the front, the back and the liveness clip can otherwise
 * overlap, and on Android cancelling one transcode stops every running one.
 */
export function serialQueue(): <T>(task: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(task: () => Promise<T>): Promise<T> => {
    const run = tail.then(task, task);
    tail = run.catch(() => undefined);
    return run;
  };
}
