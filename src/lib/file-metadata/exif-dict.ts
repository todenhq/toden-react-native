// The EXIF the photo library hands back with a picked photo (`exif: true`),
// as one flat set of tag names. iOS lists its GPS tags as `GPS<tag>`, in
// decimal degrees with their references; Android lists every tag by its EXIF
// name, its GPS position as rationals the bridge cannot be trusted to carry,
// so a position is read from the dictionary on iOS only (the file's own bytes
// give it on Android). Raw values: the server cleans them.
import type { FileMetadataValues } from './types';

type Dict = Record<string, unknown>;

/** PURE. A number from a number, a numeric string, a rational "a/b", or the first of an array. */
export function numberOf(value: unknown): number | undefined {
  if (Array.isArray(value)) return numberOf(value[0]);
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string') return undefined;
  const rational = /^\s*(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*$/.exec(value);
  if (rational) return Number(rational[2]) ? Number(rational[1]) / Number(rational[2]) : undefined;
  const n = Number(value);
  return value.trim() !== '' && Number.isFinite(n) ? n : undefined;
}

const text = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() ? value.trim() : undefined);

/** PURE. The nested `{Exif}`, `{TIFF}` and `{GPS}` dictionaries some versions return, flattened. */
function flatten(exif: Dict): Dict {
  const flat: Dict = { ...exif };
  for (const [key, value] of Object.entries(exif)) {
    if (!/^\{\w+\}$/.test(key) || !value || typeof value !== 'object') continue;
    const prefix = key === '{GPS}' ? 'GPS' : '';
    for (const [inner, v] of Object.entries(value as Dict)) if (flat[prefix + inner] === undefined) flat[prefix + inner] = v;
  }
  return flat;
}

const withOffset = (date: unknown, offset: unknown) => {
  const d = text(date);
  const o = text(offset);
  return d ? (o ? `${d}${o}` : d) : undefined;
};

/** PURE. The allow-listed values of a picker's EXIF dictionary; `ios` reads its GPS position too. */
export function valuesFromExifDict(exif: Dict | null | undefined, ios: boolean): FileMetadataValues {
  if (!exif || typeof exif !== 'object') return {};
  const e = flatten(exif);
  const flash = numberOf(e['Flash']);
  const colour = numberOf(e['ColorSpace']);
  const latitude = numberOf(e['GPSLatitude']);
  const longitude = numberOf(e['GPSLongitude']);
  const hasPosition = latitude !== undefined && longitude !== undefined;
  const signed = (v: number, ref: unknown, negative: string) => (text(ref)?.toUpperCase() === negative ? -Math.abs(v) : v);
  const altitude = numberOf(e['GPSAltitude']);
  return {
    capture: {
      takenAt: withOffset(e['DateTimeOriginal'], e['OffsetTimeOriginal']),
      digitizedAt: withOffset(e['DateTimeDigitized'], e['OffsetTimeDigitized']),
      make: text(e['Make']),
      model: text(e['Model']),
      lensMake: text(e['LensMake']),
      lensModel: text(e['LensModel']),
      iso: numberOf(e['ISOSpeedRatings'] ?? e['PhotographicSensitivity']),
      exposureTime: numberOf(e['ExposureTime']),
      fNumber: numberOf(e['FNumber']),
      focalLength: numberOf(e['FocalLength']),
      focalLength35mm: numberOf(e['FocalLenIn35mmFilm'] ?? e['FocalLengthIn35mmFilm']),
      flashFired: flash === undefined ? undefined : (flash & 1) === 1,
      orientation: numberOf(e['Orientation']),
      colourSpace: colour === 1 ? 'sRGB' : colour === 65535 ? 'Uncalibrated' : undefined,
    },
    file: { width: numberOf(e['PixelXDimension'] ?? e['ImageWidth']), height: numberOf(e['PixelYDimension'] ?? e['ImageLength']) },
    software: { name: text(e['Software']), modifiedAt: withOffset(e['DateTime'], e['OffsetTime']) },
    ...(ios && hasPosition
      ? {
          location: {
            latitude: signed(latitude, e['GPSLatitudeRef'], 'S'),
            longitude: signed(longitude, e['GPSLongitudeRef'], 'W'),
            altitude: altitude === undefined ? undefined : numberOf(e['GPSAltitudeRef']) === 1 ? -altitude : altitude,
            accuracy: numberOf(e['GPSHPositioningError']),
            dop: numberOf(e['GPSDOP']),
          },
        }
      : {}),
    ...(hasPosition || e['GPSLatitude'] !== undefined ? { hadLocation: true } : {}),
  };
}

/** PURE. The two sets merged: the file's own bytes first, the dictionary filling what they lack. */
export function mergeFileMetadata(primary: FileMetadataValues, fallback: FileMetadataValues): FileMetadataValues {
  const out: Record<string, unknown> = { ...fallback };
  for (const [key, value] of Object.entries(primary)) {
    if (value === undefined) continue;
    const base = out[key];
    out[key] = value && typeof value === 'object' && base && typeof base === 'object'
      ? { ...(base as object), ...Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) }
      : value;
  }
  return out as FileMetadataValues;
}
