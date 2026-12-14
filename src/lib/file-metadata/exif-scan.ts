// Finding EXIF and XMP inside a whole file (a JPEG's APP1 segment, an HEIC's
// Exif item, PNG's eXIf or WebP's EXIF chunk), by their markers. Plain
// Uint8Array (the server and the web SDK carry the same file).
import { tiffStart } from './tiff';

/** PURE. HDR and depth flags from an XMP packet's text, when it names them. */
export function xmpFlags(xmp: string): { hdr?: true; depth?: true } {
  return {
    ...(/hdrgm:Version|HDRGainMap|apdi:/i.test(xmp) ? { hdr: true as const } : {}),
    ...(/GDepth:|depthmap|DepthData/i.test(xmp) ? { depth: true as const } : {}),
  };
}

/**
 * PURE. The EXIF block inside a JPEG (its APP1 `Exif` segment), or one found
 * by its `Exif\0\0` marker followed by a TIFF header anywhere in the first
 * `scanLimit` bytes (HEIC, PNG's eXIf, WebP's EXIF chunk). Null when none.
 */
export function findExifBlock(bytes: Uint8Array, scanLimit = 16 * 1024 * 1024): Uint8Array | null {
  const end = Math.min(bytes.length, scanLimit) - 14;
  for (let i = 0; i < end; i++) {
    if (bytes[i] !== 0x45 || bytes[i + 1] !== 0x78 || bytes[i + 2] !== 0x69 || bytes[i + 3] !== 0x66 || bytes[i + 4] !== 0 || bytes[i + 5] !== 0) continue;
    const block = bytes.subarray(i, Math.min(bytes.length, i + 256 * 1024));
    if (tiffStart(block) === 6) return block;
  }
  return null;
}

/** PURE. The XMP packet's text in the first `scanLimit` bytes, or null. */
export function findXmp(bytes: Uint8Array, scanLimit = 2 * 1024 * 1024): string | null {
  const window = bytes.subarray(0, Math.min(bytes.length, scanLimit));
  let text = '';
  for (let i = 0; i < window.length; i += 65536) text += String.fromCharCode(...window.subarray(i, i + 65536));
  const start = text.indexOf('<x:xmpmeta');
  if (start === -1) return null;
  const end = text.indexOf('</x:xmpmeta>', start);
  return text.slice(start, end === -1 ? start + 65536 : end);
}
