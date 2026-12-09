// Each document side's still and its recording, kept as ONE pair.
//
// The server compares each still with the recording of the same side to catch
// an injected capture, so a recording from a different capture than its still
// is a wrong answer, not just untidy evidence. Two rules keep them paired:
//
//  • Every capture of a side gets a new number. A recording upload is stored
//    only while the capture it was made for is still that side's capture, and
//    only beside the still it was captured with, so a slow upload of a
//    replaced capture can never land beside the new photo. The submission
//    waits for an upload still on its way (lib/documentRecordingUploads.ts).
//  • Continue clears every document media id before uploading, then sets each
//    side's still and recording from this capture only. A retake with no
//    recording (a gallery photo, a clip that would not compress or upload, the
//    wait running out) therefore submits no recording rather than the old one,
//    and a back left from a two-sided ID picked earlier is not submitted with a
//    one-sided one.
//
// Pure, so the pairing is tested without a camera (documentRecordings.test.ts).

import type { MediaIdKey } from '../store/state';
import type { UploadCapture } from '../services/api-types';
import type { PendingDocumentRecording } from './documentRecordingUploads';

export type DocumentRecordingSide = 'front' | 'back';

/** The media ids one document capture owns. */
export const DOCUMENT_MEDIA_KEYS: MediaIdKey[] = [
  'documentFront',
  'documentBack',
  'documentFrontVideo',
  'documentBackVideo',
];

const STILL_KEY: Record<DocumentRecordingSide, MediaIdKey> = { front: 'documentFront', back: 'documentBack' };

/** One side's current capture: its recording (or none), its number, and how
 *  its photo was taken (the SDK's camera, or a picked file), which its upload
 *  tells the server. */
export interface SideRecording {
  path: string | null;
  capture: number;
  source: UploadCapture | null;
}

export type SideRecordings = Record<DocumentRecordingSide, SideRecording>;

export function emptySideRecordings(): SideRecordings {
  return {
    front: { path: null, capture: 0, source: null },
    back: { path: null, capture: 0, source: null },
  };
}

/** A new capture of [side]: its own recording, or null for a gallery photo,
 *  and how its photo was taken (null when nothing was). */
export function recordCapture(
  recordings: SideRecordings,
  side: DocumentRecordingSide,
  path: string | null,
  source: UploadCapture | null = null,
): void {
  recordings[side] = { path, capture: recordings[side].capture + 1, source };
}

/** The side was retaken: nothing captured yet, and any upload in flight is stale. */
export function dropCapture(recordings: SideRecordings, side: DocumentRecordingSide): void {
  recordCapture(recordings, side, null);
}

export interface CapturedDocumentSide {
  side: DocumentRecordingSide;
  /** The still to upload. */
  uri: string;
  recording: string | null;
  /** The capture number when Continue was pressed. */
  capture: number;
  /** How the still was taken; null when not known. */
  source: UploadCapture | null;
}

export interface DocumentUploadDeps {
  /** Uploads a still, saying how it was taken; throws when it cannot (the step shows the error). */
  uploadStill: (uri: string, side: DocumentRecordingSide, source: UploadCapture | null) => Promise<string>;
  /** Uploads a recording; null when it is skipped or fails (best-effort). */
  uploadRecording: (path: string, side: DocumentRecordingSide) => Promise<string | null>;
  setMediaId: (key: MediaIdKey, mediaId: string) => void;
  clearMediaIds: (keys: MediaIdKey[]) => void;
  /** Files a landed recording beside the still it was captured with,
   *  wherever that still is held by then (store/document-recording-landing.ts). */
  attachRecording: (side: DocumentRecordingSide, stillMediaId: string, recordingMediaId: string) => void;
  /** Registers a recording upload, so the submission can wait for it
   *  (lib/documentRecordingUploads.ts). */
  trackRecording: (pending: PendingDocumentRecording) => void;
  /** Whether [capture] is still [side]'s current capture. */
  isCurrent: (side: DocumentRecordingSide, capture: number) => boolean;
  /** How long Continue waits for a recording before moving on. The upload
   *  keeps going after this, is stored if it lands while its capture is still
   *  the side's, and the submission waits for it, bounded. */
  recordingWaitMs: number;
}

/**
 * Uploads each side's still, then its own recording, and stores the ids.
 * Returns the stills uploaded, for the capture check. Throws when a still
 * fails to upload; a recording never throws.
 */
export async function uploadDocumentSides(
  sides: CapturedDocumentSide[],
  deps: DocumentUploadDeps,
): Promise<{ side: DocumentRecordingSide; mediaId: string }[]> {
  deps.clearMediaIds(DOCUMENT_MEDIA_KEYS);
  const uploaded: { side: DocumentRecordingSide; mediaId: string }[] = [];
  for (const { side, uri, recording, capture, source } of sides) {
    const mediaId = await deps.uploadStill(uri, side, source);
    deps.setMediaId(STILL_KEY[side], mediaId);
    uploaded.push({ side, mediaId });
    if (!recording) continue;
    const isCurrent = () => deps.isCurrent(side, capture);
    const work = deps
      .uploadRecording(recording, side)
      .then((id) => {
        if (id && isCurrent()) deps.attachRecording(side, mediaId, id);
      })
      .catch(() => undefined);
    deps.trackRecording({ side, stillMediaId: mediaId, isCurrent, landed: work });
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      work,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, deps.recordingWaitMs);
      }),
    ]);
    if (timer) clearTimeout(timer);
  }
  return uploaded;
}

// ─── A recording long enough to be checked ───────────────────────────────────
//
// The server reads a side's recording twice a second and needs three readings
// to compare the photo with it; a shorter recording is "not checked", which
// lets an injected side through unexamined. A back whose recording began only
// when the back's turn came was photographed about a second later, the card
// already steady in the frame: 4 of 11 two-sided captures were not checked on
// the back (measured 2026-11-21). So no photo of either side is taken until
// its recording has run this long, and the back's recording starts this long
// before the turn-over wait ends, so the wait is not added to it.
//
// Mirrors the web SDK's lib/document-recordings.ts.

/** The least a side's recording runs before its photo is taken. */
export const MIN_RECORDED_MS = 2200;

/** What the recorder says about the take in hand. */
export interface RecordingProgress {
  /** A take is under way: starting, or recording. False once it stopped, failed or was never begun. */
  live: boolean;
  /** When it began to record; null while it is still starting. */
  startedAt: number | null;
}

/**
 * How much longer the photo must wait for its recording. Nothing where no
 * recording is under way (none will come, so nobody is kept waiting); the
 * whole length while the recorder is still starting.
 */
export function recordingShortBy(progress: RecordingProgress, now: number): number {
  if (!progress.live) return 0;
  if (progress.startedAt === null) return MIN_RECORDED_MS;
  return Math.max(0, Math.ceil(MIN_RECORDED_MS - (now - progress.startedAt)));
}
