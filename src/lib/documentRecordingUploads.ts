// The document recordings still uploading, so the submission can wait for them.
//
// Continue waits a bounded while for each side's recording (DOC_VIDEO_WAIT_MS
// in screens/DocumentCaptureStep.tsx) so nobody sits on a spinner; the upload
// carries on in the background. A recording that landed only after the
// verification was submitted reached the server too late: the server sends a
// scanned side with no recording to manual review, so a slow clip cost an
// honest applicant a review. The capture step therefore registers each upload
// here, and the submission waits for the ones still in flight, bounded, before
// it reads the media ids it sends.
//
// Each upload is registered under the media id of the still it was captured
// with. Only a recording whose still is the one being submitted is waited for,
// and only while its capture is still its side's capture (a retake makes it
// stale), so a recording of a replaced capture is never waited for or sent.
// Pure, so the wait is tested without a camera (documentRecordingUploads.test.ts).

import type { DocumentRecordingSide } from './documentRecordings';

/** How long the submission waits, at most, for document recordings still
 *  uploading. Counted from the submit, and run alongside the device
 *  fingerprint (itself bounded to about 5 s), so it costs nothing beyond the
 *  fingerprint unless a clip is still on its way. By the submit a clip has
 *  already had Continue's 8 s plus every step after it (liveness alone takes
 *  15 s or more); 25 s more covers the slow tail of the 45 s transcode budget
 *  and a hotspot upload of a clip under the 25 MB ceiling, and still leaves
 *  the person on the submitting screen for well under half a minute. */
export const SUBMIT_RECORDING_WAIT_MS = 25_000;

/** One recording upload still on its way. */
export interface PendingDocumentRecording {
  side: DocumentRecordingSide;
  /** The media id of the still this recording was captured with. */
  stillMediaId: string;
  /** Whether that capture is still its side's capture; false after a retake. */
  isCurrent: () => boolean;
  /** Settles once the upload has landed (and its id was stored) or failed. Never rejects. */
  landed: Promise<void>;
}

export interface DocumentRecordingUploadsTimers {
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

export interface DocumentRecordingUploads {
  /** Registers an upload; it leaves the registry by itself once it settles. */
  track(pending: PendingDocumentRecording): void;
  /** Forgets every upload whose capture was retaken. */
  forgetStale(): void;
  /** Forgets everything (a fresh run). */
  clear(): void;
  /** The uploads still on their way for these stills, of current captures only. */
  pendingFor(stillMediaIds: ReadonlySet<string>): PendingDocumentRecording[];
  /**
   * Waits for the uploads still on their way for these stills, at most
   * `boundMs`. Resolves at once when none is; never rejects.
   */
  settle(stillMediaIds: ReadonlySet<string>, boundMs: number, timers?: DocumentRecordingUploadsTimers): Promise<void>;
}

export function createDocumentRecordingUploads(): DocumentRecordingUploads {
  let pending: PendingDocumentRecording[] = [];

  const pendingFor = (stillMediaIds: ReadonlySet<string>) =>
    pending.filter((p) => stillMediaIds.has(p.stillMediaId) && p.isCurrent());

  return {
    track(entry) {
      pending.push(entry);
      const leave = () => {
        pending = pending.filter((p) => p !== entry);
      };
      entry.landed.then(leave, leave);
    },
    forgetStale() {
      pending = pending.filter((p) => p.isCurrent());
    },
    clear() {
      pending = [];
    },
    pendingFor,
    async settle(stillMediaIds, boundMs, timers = {}) {
      const waiting = pendingFor(stillMediaIds);
      if (waiting.length === 0) return;
      const setTimer = timers.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
      const clearTimer = timers.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
      let handle: unknown;
      const deadline = new Promise<void>((resolve) => {
        handle = setTimer(resolve, boundMs);
      });
      const all = Promise.all(waiting.map((p) => p.landed.catch(() => undefined))).then(() => undefined);
      await Promise.race([all, deadline]);
      clearTimer(handle);
    },
  };
}
