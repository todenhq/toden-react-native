// ---------------------------------------------------------------------------
// A photo off the SDK's camera, saved behind its preview.
//
// The camera hands the photo back the moment its file exists. The step shows
// it at once (the preview card, from the photo's own file), and the shrink,
// the size check and the upload run behind it while the step's Continue reads
// "Saving…". A failure stays on the preview with Retry (the same photo again)
// and Retake (the camera again), never a silent wait on the camera.
//
// Free of React Native so the order can be tested; screens/usePhotoSave.ts is
// the hook the steps use.
// ---------------------------------------------------------------------------

export type PhotoSaveStatus = 'saving' | 'failed';

/** The photo shown while it is saved, or after its save failed. */
export interface PendingPhoto {
  /** Which document it is for (a slot or group key; '' for proof of address). */
  key: string;
  /** The photo as taken: what the preview draws. */
  uri: string;
  status: PhotoSaveStatus;
}

/**
 * Runs one save. `report` hears 'saving' first (synchronously, so the preview
 * is drawn before any work starts), then null on success or 'failed'. `run`
 * answers whether the document was stored; a throw counts as a failure.
 */
export async function savePhoto(
  run: () => Promise<boolean>,
  report: (status: PhotoSaveStatus | null) => void,
): Promise<boolean> {
  report('saving');
  let ok = false;
  try {
    ok = await run();
  } catch {
    ok = false;
  }
  report(ok ? null : 'failed');
  return ok;
}

/** The pending photo for one document, or null. */
export function pendingFor(pending: PendingPhoto | null, key: string): PendingPhoto | null {
  return pending && pending.key === key ? pending : null;
}

/** True while some photo of the step is still being saved: Continue waits. */
export function photoSaving(pending: PendingPhoto | null): boolean {
  return pending?.status === 'saving';
}

/** The text keys the preview and Continue use. */
export const PHOTO_SAVE_COPY = {
  /** Over the preview while it saves. */
  taken: 'uploadDocument.photo.taken',
  /** Continue, while it saves. */
  saving: 'uploadDocument.photo.saving',
  retry: 'uploadDocument.tryAgain',
  retake: 'common.retake',
} as const;
