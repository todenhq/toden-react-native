// A file's own details, sent with its upload as `fileMetadata` (a JSON
// object): read from the original before the SDK compresses it, which strips
// them. The server keeps an allow-list of these keys, checks every value, and
// shows them to the verifying organisation's team only. Never a file name.

/** Which way a live camera faced: the screen side, the far side, or a camera plugged in. */
export type CameraFacing = 'front' | 'back' | 'external';

export interface FileMetadataValues {
  capture?: {
    takenAt?: string; digitizedAt?: string; make?: string; model?: string; lensMake?: string; lensModel?: string;
    iso?: number; exposureTime?: number; fNumber?: number; focalLength?: number; focalLength35mm?: number;
    flashFired?: boolean; orientation?: number; colourSpace?: string; hdr?: boolean; depth?: boolean;
    frameWidth?: number; frameHeight?: number; frameRate?: number; facing?: CameraFacing;
  };
  file?: { mimeType?: string; sizeBytes?: number; extension?: string; width?: number; height?: number; lastModified?: string };
  software?: { name?: string; modifiedAt?: string };
  location?: { latitude?: number; longitude?: number; altitude?: number; accuracy?: number; dop?: number; takenAt?: string };
  hadLocation?: boolean;
}

/** PURE. A local time as `YYYY-MM-DDTHH:MM:SS+HH:MM`, its offset the device's own. */
export function localIsoWithOffset(date: Date): string {
  const pad = (n: number) => String(Math.trunc(Math.abs(n))).padStart(2, '0');
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${sign}${pad(offset / 60)}:${pad(offset % 60)}`;
}

/** PURE. The value without its empty groups; null when nothing is left. */
export function compactFileMetadata(values: FileMetadataValues): FileMetadataValues | null {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'object') {
      const inner = Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== null && v !== ''));
      if (Object.keys(inner).length > 0) out[key] = inner;
    } else out[key] = value;
  }
  return Object.keys(out).length > 0 ? (out as FileMetadataValues) : null;
}
