// ---------------------------------------------------------------------------
// The photo camera's shutter, from the press to the photo handed back.
//
// Testers were left holding the document for one to three seconds after the
// press, not knowing whether to keep still (user, 2026-12-12). So the press is
// answered at once (the flash, the haptic and a dim over the feed, drawn by
// PhotoViewfinder), the line under the top bar says "Got it. You can put the
// document down." the moment the sensor reports the picture (or the file
// arrives first), "Hold still…" only if the sensor is slower than
// HOLD_STILL_AFTER_MS, and the photo goes back to the step as soon as its file
// exists. Shrinking and uploading run behind the step's preview, never here.
//
// Free of React Native, so the order of events can be tested on its own.
// ---------------------------------------------------------------------------

import { photoFileName, photoFileUri, photoMimeType, type CapturedPhoto } from './photoMode';

/** How long the sensor may take before the line asks the person to hold still. */
export const HOLD_STILL_AFTER_MS = 150;

/** What the feed shows after the press. */
export type ShutterLine = 'holdStill' | 'taken';

export interface ShutterEvents {
  /** Nothing from the sensor after HOLD_STILL_AFTER_MS: "Hold still…". */
  holdStill: () => void;
  /** The sensor has the picture, or the file came first: "Got it…". */
  taken: () => void;
  /** The file exists: freeze it over the feed and hand it back. */
  photo: (photo: CapturedPhoto) => void;
  /** The capture failed: clear the overlay, the shutter works again. */
  failed: () => void;
}

export interface ShutterTimers {
  set: (run: () => void, ms: number) => unknown;
  clear: (handle: unknown) => void;
}

const realTimers: ShutterTimers = {
  set: (run, ms) => setTimeout(run, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/**
 * Takes the still and reports each moment. `take` is the camera's capture,
 * handed a callback to call when the sensor has the picture (VisionCamera's
 * `onDidCapturePhoto`). Resolves true when a photo was handed back.
 */
export async function runShutter(
  take: (sensorDone: () => void) => Promise<{ filePath: string }>,
  events: ShutterEvents,
  options: { sizeOf?: (uri: string) => number | null; timers?: ShutterTimers } = {},
): Promise<boolean> {
  const timers = options.timers ?? realTimers;
  let taken = false;
  let settled = false;
  const timer = timers.set(() => {
    if (!taken && !settled) events.holdStill();
  }, HOLD_STILL_AFTER_MS);
  const markTaken = (): void => {
    if (taken || settled) return;
    taken = true;
    timers.clear(timer);
    events.taken();
  };
  try {
    const file = await take(markTaken);
    markTaken();
    settled = true;
    const uri = photoFileUri(file.filePath);
    let fileSize: number | null = null;
    try {
      fileSize = options.sizeOf?.(uri) ?? null;
    } catch {
      fileSize = null;
    }
    events.photo({ uri, mimeType: photoMimeType(file.filePath), fileSize, fileName: photoFileName(file.filePath) });
    return true;
  } catch {
    settled = true;
    timers.clear(timer);
    events.failed();
    return false;
  }
}

/** The text key of the line over the feed after the press. */
export function shutterLineKey(line: ShutterLine): string {
  return line === 'taken' ? 'uploadDocument.photo.taken' : 'uploadDocument.hint.holdStill';
}
