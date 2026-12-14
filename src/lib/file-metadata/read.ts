// Reading a photo's or file's own details on the device, before the SDK
// crops or compresses it (which strips them): the EXIF and XMP in the file's
// first bytes (camera, settings, dates, the GPS position), else what the
// photo library handed back with it, and the file's type, size and
// extension, never its name. A PDF gives its file facts; the server reads the
// rest. Best effort and bounded: a failure gives what could be read, or null.
import { nativeModulePresent } from '../native-module-present';
import { readExif } from './exif';
import { findExifBlock, findXmp, xmpFlags } from './exif-scan';
import { mergeFileMetadata, valuesFromExifDict } from './exif-dict';
import { compactFileMetadata, type FileMetadataValues } from './types';

/** How much of the file is read: an HEIC can hold its EXIF well past the start. */
const READ_BYTES = 8 * 1024 * 1024;
const XMP_SCAN_BYTES = 256 * 1024;

/** What is known of the original besides its bytes. */
export interface OriginalFile {
  uri: string;
  mimeType?: string | null;
  /** Size in bytes, when the picker reports it. */
  size?: number | null;
  /** Its name, for the extension only: the name itself is never kept. */
  name?: string | null;
  /** The photo library's EXIF dictionary (`exif: true`). */
  exif?: Record<string, unknown> | null;
}

/** PURE. The extension, lower case, from a name or a URI; never the name. */
export function extensionOf(name: string | null | undefined): string | undefined {
  const match = name ? /\.([a-z0-9]{1,10})(?:[?#].*)?$/i.exec(name) : null;
  return match ? match[1]!.toLowerCase() : undefined;
}

/** PURE. The image type the bytes are, from their signature, or undefined. */
export function sniffImageType(b: Uint8Array): string | undefined {
  const ascii = (from: number, to: number) => (b.length >= to ? String.fromCharCode(...b.subarray(from, to)) : '');
  if (b.length > 2 && b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b.length > 4 && b[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image/png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (ascii(4, 8) === 'ftyp') return ascii(8, 12) === 'avif' ? 'image/avif' : 'image/heic';
  return undefined;
}

/** PURE. The details in an image's first bytes (raw; the server cleans them). */
export function imageMetadataOf(bytes: Uint8Array): FileMetadataValues {
  const block = findExifBlock(bytes, READ_BYTES);
  const exif = block ? readExif(block) : null;
  const xmp = findXmp(bytes, XMP_SCAN_BYTES);
  return {
    capture: { ...exif?.capture, ...(xmp ? xmpFlags(xmp) : {}) },
    file: exif?.file,
    software: exif?.software,
    location: exif?.location,
    ...(exif ? { hadLocation: exif.hadLocation } : {}),
  };
}

/** Whether this is iOS, read lazily so the upload path loads without the native runtime (tests). */
function onIos(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('react-native') as typeof import('react-native')).Platform.OS === 'ios';
  } catch {
    return false;
  }
}

/** The file's first bytes, or null when it cannot be opened. */
function firstBytes(uri: string): { bytes: Uint8Array; size: number | null } | null {
  // Loaded lazily, behind the native-module check, as the signed capture does:
  // an app built without the file system module still uploads, without details.
  if (!nativeModulePresent('FileSystem')) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { File } = require('expo-file-system') as typeof import('expo-file-system');
    const handle = new File(uri).open();
    try {
      const size = handle.size ?? null;
      return { bytes: handle.readBytes(Math.min(size ?? READ_BYTES, READ_BYTES)), size };
    } finally {
      handle.close();
    }
  } catch {
    return null;
  }
}

/** The original's details, or null when nothing could be read. Never throws. */
export async function readFileMetadata(original: OriginalFile): Promise<FileMetadataValues | null> {
  try {
    const mimeType = original.mimeType?.split(';')[0]?.toLowerCase() || undefined;
    const isPdf = mimeType === 'application/pdf';
    const read = isPdf ? null : firstBytes(original.uri);
    const fromBytes = read ? imageMetadataOf(read.bytes) : {};
    // A camera's own file may be HEIC or JPEG: its bytes say which.
    const fileType = mimeType ?? (read ? sniffImageType(read.bytes) : undefined);
    const fromDict = valuesFromExifDict(original.exif, onIos());
    const merged = mergeFileMetadata(fromBytes, fromDict);
    return compactFileMetadata({
      ...merged,
      file: {
        ...merged.file,
        mimeType: fileType,
        sizeBytes: original.size ?? read?.size ?? undefined,
        extension: extensionOf(original.name) ?? extensionOf(original.uri),
      },
    });
  } catch {
    return null;
  }
}
