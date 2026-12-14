// A camera still the SDK takes itself and re-encodes before it is sent (the
// silent frame): its own details are read from the file the camera wrote,
// before the re-encode strips them (EXIF: camera, lens, settings, the time
// taken), and what the capture itself knows fills what the file leaves out:
// the moment it was taken and which way the camera faced. Best effort: never
// throws, and a failed read leaves the capture's own facts.
import { mergeFileMetadata } from './exif-dict';
import { readFileMetadata } from './read';
import { compactFileMetadata, localIsoWithOffset, type CameraFacing, type FileMetadataValues } from './types';

/** What the capture knows of a still it took. */
export interface StillFacts {
  takenAt: Date;
  facing?: CameraFacing | null;
}

/** PURE. A camera's position as a facing; null when it does not say. */
export function cameraFacing(position: string | null | undefined): CameraFacing | null {
  return position === 'front' || position === 'back' || position === 'external' ? position : null;
}

/** PURE. What the capture knows of a still, in the upload's capture group. */
export function stillCaptureFacts(facts: StillFacts): FileMetadataValues {
  const valid = !Number.isNaN(facts.takenAt.getTime());
  return { capture: { takenAt: valid ? localIsoWithOffset(facts.takenAt) : undefined, facing: facts.facing ?? undefined } };
}

/** The still's details: its file's own first, the capture's facts after. Null when nothing is known. Never throws. */
export async function readCameraStillMetadata(uri: string, facts: StillFacts): Promise<FileMetadataValues | null> {
  try {
    const fromFile = await readFileMetadata({ uri }).catch(() => null);
    return compactFileMetadata(mergeFileMetadata(fromFile ?? {}, stillCaptureFacts(facts)));
  } catch {
    return null;
  }
}
