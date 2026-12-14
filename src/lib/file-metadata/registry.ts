// The original's details, kept with the file made from it: a photo is
// cropped and compressed into a new file before it is sent, so its details
// are read first and remembered by the new file's URI, which the upload
// looks up. Bounded, the oldest forgotten first.
import type { FileMetadataValues } from './types';

const KEPT = 32;
const details = new Map<string, Promise<FileMetadataValues | null>>();

/** Remembers the original's details (or their read, still running) for the file at [uri]. */
export function rememberFileMetadata(uri: string, values: FileMetadataValues | null | Promise<FileMetadataValues | null>): void {
  details.delete(uri);
  details.set(uri, Promise.resolve(values).catch(() => null));
  while (details.size > KEPT) {
    const oldest = details.keys().next().value;
    if (oldest === undefined) break;
    details.delete(oldest);
  }
}

/** The details remembered for [uri]: undefined when none were, null when they could not be read. */
export function fileMetadataFor(uri: string): Promise<FileMetadataValues | null> | undefined {
  return details.get(uri);
}

/** Test hook: forgets everything. */
export function resetFileMetadata(): void {
  details.clear();
}
