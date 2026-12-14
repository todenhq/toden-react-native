// The details an upload carries: the caller's own, else those remembered for
// its file (read from the original before it was cropped or compressed),
// else a camera capture's or a PDF's own file, read now. Bounded in time, so
// an upload never waits noticeably for it.
import type { MediaUploadType, UploadOptions } from '../../services/api';
import { uploadCameraRole } from '../capture-cameras';
import { readFileMetadata } from './read';
import { fileMetadataFor } from './registry';
import type { FileMetadataValues } from './types';

const READ_BUDGET_MS = 1_500;

function within<T>(work: Promise<T>, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => { timer = setTimeout(() => resolve(fallback), READ_BUDGET_MS); });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/** The `fileMetadata` an upload sends, or null. Never throws. */
export async function uploadFileMetadata(
  file: { uri: string; type?: string | null; name?: string | null },
  type: MediaUploadType,
  opts: UploadOptions,
): Promise<FileMetadataValues | null> {
  try {
    if (opts.fileMetadata !== undefined) return opts.fileMetadata;
    const remembered = fileMetadataFor(file.uri);
    if (remembered) return await within(remembered, null);
    // A PDF is sent as chosen, and a camera capture as the camera wrote it
    // (the selfie): their own file is the original.
    // A recording or depth frame is not read.
    const pdf = file.type?.split(';')[0] === 'application/pdf';
    const cameraStill = !/video|depth/.test(type) && uploadCameraRole(type, opts) !== null;
    if (!pdf && !cameraStill) return null;
    return await within(readFileMetadata({ uri: file.uri, mimeType: file.type, name: file.name }), null);
  } catch {
    return null;
  }
}
