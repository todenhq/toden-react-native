// ─── The document review kept for Back on a multi-ID flow ────────────────────
//
// The capture screen holds its photos in its own state, which dies with the
// step. On a multi-ID flow each ID is committed (and its working capture
// cleared) when the person leaves it, so Back into that ID would otherwise
// reopen the camera for a document that is still perfectly good. The screen
// hands its review to the store as it leaves (keepDocumentPreview), the commit
// carries it in the ID's slot, and Back restores it, so the capture reopens on
// the same review.
//
// In memory only: never saved with the session's progress and never sent. The
// photos are the review's own compressed files, and the recordings are the
// local clip paths the review would have uploaded, so a retake of one side
// still sends the other side's clip. Mirrors the Flutter SDK's
// config/document_capture_preview.dart.

import type { VerificationMediaIds } from '../store/state';
import type { UploadCapture } from '../services/api-types';
import { emptySideRecordings, recordCapture, type SideRecordings } from './documentRecordings';

export interface DocumentCapturePreview {
  /** The ID these photos are of, so they are never shown for another one. */
  idType: string;
  front: string;
  back?: string;
  frontRecording?: string;
  backRecording?: string;
  /** How each photo was taken, so a retake of the other side still says it. */
  frontSource?: UploadCapture;
  backSource?: UploadCapture;
  /**
   * The photos were last checked against ANOTHER country (store/document-
   * country.ts, the country hint): Continue on the reopened review runs the
   * capture check again, on the uploads already made, instead of moving
   * straight on. A cut-off or faceless photo must not ride through a country
   * change unchecked.
   */
  recheck?: boolean;
}

/**
 * The review the capture screen should reopen on, or null for the camera.
 *
 * Only a review that is still the working ID's, with its photos still
 * uploaded, comes back: anything else is a capture to take afresh.
 */
export function documentPreviewToRestore(state: {
  documentPreview: DocumentCapturePreview | null;
  selectedIdType: string | null;
  mediaIds: VerificationMediaIds;
}): DocumentCapturePreview | null {
  const preview = state.documentPreview;
  if (!preview) return null;
  if (state.selectedIdType !== preview.idType) return null;
  if (!state.mediaIds.documentFront) return null;
  if (preview.back && !state.mediaIds.documentBack) return null;
  return preview;
}

/**
 * The recordings a restored review starts with: each side's clip, as its
 * first capture, so a retake of the other side uploads this one again beside
 * its photo rather than dropping it.
 */
export function restoredRecordings(preview: DocumentCapturePreview): SideRecordings {
  const recordings = emptySideRecordings();
  recordCapture(recordings, 'front', preview.frontRecording ?? null, preview.frontSource ?? null);
  if (preview.back) recordCapture(recordings, 'back', preview.backRecording ?? null, preview.backSource ?? null);
  return recordings;
}

/** The review a capture screen hands over as it leaves: its photos and the
 *  clip each side would upload. */
export function keptDocumentPreview(
  idType: string,
  front: string,
  back: string | null,
  recordings: SideRecordings,
): DocumentCapturePreview {
  return {
    idType,
    front,
    ...(back ? { back } : {}),
    ...(recordings.front.path ? { frontRecording: recordings.front.path } : {}),
    ...(back && recordings.back.path ? { backRecording: recordings.back.path } : {}),
    ...(recordings.front.source ? { frontSource: recordings.front.source } : {}),
    ...(back && recordings.back.source ? { backSource: recordings.back.source } : {}),
  };
}
