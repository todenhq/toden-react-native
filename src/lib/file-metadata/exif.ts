// A small EXIF (TIFF) reader for the allow-listed tags only (user request
// 2026-12-13). Plain Uint8Array and DataView, no Node APIs: the server and
// the web SDK carry the same reader. It reads the picture's camera,
// dates, exposure, orientation, pixel size and the GPS position the file
// carried, which the server shows to the verifying team only.

import { TiffView, tiffStart, type Value } from './tiff';

/** The allow-listed tags of one picture, raw (the allow-list schema cleans them). */
export interface ExifFacts {
  capture: Record<string, string | number | boolean>;
  file: Record<string, number>;
  software: Record<string, string>;
  location: Record<string, string | number>;
  hadLocation: boolean;
}

const IFD0 = { make: 0x010f, model: 0x0110, orientation: 0x0112, software: 0x0131, dateTime: 0x0132, exif: 0x8769, gps: 0x8825 } as const;
const EXIF = {
  exposureTime: 0x829a, fNumber: 0x829d, iso: 0x8827, dateTimeOriginal: 0x9003, dateTimeDigitized: 0x9004,
  offsetTime: 0x9010, offsetTimeOriginal: 0x9011, offsetTimeDigitized: 0x9012, flash: 0x9209, focalLength: 0x920a,
  colourSpace: 0xa001, pixelWidth: 0xa002, pixelHeight: 0xa003, focalLength35mm: 0xa405, lensMake: 0xa433, lensModel: 0xa434,
} as const;
const GPS = {
  latitudeRef: 0x01, latitude: 0x02, longitudeRef: 0x03, longitude: 0x04, altitudeRef: 0x05, altitude: 0x06,
  timeStamp: 0x07, dop: 0x0b, dateStamp: 0x1d, positioningError: 0x1f,
} as const;
const COLOUR_SPACES: Record<number, string> = { 1: 'sRGB', 2: 'Adobe RGB', 0xffff: 'Uncalibrated' };

const str = (v: Value | undefined): string | undefined => (typeof v === 'string' ? v : undefined);
const num = (v: Value | undefined): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const triple = (v: Value | undefined): number[] | undefined => (Array.isArray(v) && v.length === 3 ? v : undefined);

/** Degrees from EXIF's degrees, minutes and seconds, negative to the south or west. */
function degrees(v: Value | undefined, ref: Value | undefined, negative: string): number | undefined {
  const parts = triple(v) ?? (num(v) !== undefined ? [num(v)!, 0, 0] : undefined);
  if (!parts) return undefined;
  const value = parts[0]! + parts[1]! / 60 + parts[2]! / 3600;
  return str(ref)?.trim().toUpperCase() === negative ? -value : value;
}

/** The GPS clock's UTC time, from its date stamp and hours, minutes, seconds. */
function gpsTime(date: Value | undefined, time: Value | undefined): string | undefined {
  const day = str(date)?.trim();
  const parts = triple(time);
  if (!day || !parts) return undefined;
  const pad = (n: number) => String(Math.floor(n)).padStart(2, '0');
  return `${day} ${pad(parts[0]!)}:${pad(parts[1]!)}:${pad(parts[2]!)}Z`;
}

/** The position the GPS directory holds (raw; the allow-list checks the ranges). */
function gpsLocation(gps: Map<number, Value>): Record<string, string | number> {
  const altitude = num(gps.get(GPS.altitude));
  return assign({}, {
    latitude: degrees(gps.get(GPS.latitude), gps.get(GPS.latitudeRef), 'S'),
    longitude: degrees(gps.get(GPS.longitude), gps.get(GPS.longitudeRef), 'W'),
    altitude: altitude === undefined ? undefined : gps.get(GPS.altitudeRef) === 1 ? -altitude : altitude,
    accuracy: num(gps.get(GPS.positioningError)),
    dop: num(gps.get(GPS.dop)),
    takenAt: gpsTime(gps.get(GPS.dateStamp), gps.get(GPS.timeStamp)),
  });
}
const withOffset = (date: Value | undefined, offset: Value | undefined): string | undefined => {
  const d = str(date)?.trim();
  if (!d) return undefined;
  const o = str(offset)?.trim();
  return o ? `${d}${o}` : d;
};

/** Sets only the defined values. */
function assign<T extends Record<string, unknown>>(target: T, values: Record<string, unknown>): T {
  for (const [key, value] of Object.entries(values)) if (value !== undefined) (target as Record<string, unknown>)[key] = value;
  return target;
}

/** PURE. The allow-listed EXIF of a TIFF block (`Exif\0\0` prefix allowed), or null when it is not one. */
export function readExif(bytes: Uint8Array): ExifFacts | null {
  const base = tiffStart(bytes);
  if (base < 0) return null;
  const tiff = new TiffView(bytes, base);
  const first = tiff.u32(4);
  if (first === null) return null;
  const ifd0 = tiff.directory(first, new Set(Object.values(IFD0)));
  const exifAt = num(ifd0.get(IFD0.exif));
  const exif = exifAt ? tiff.directory(exifAt, new Set(Object.values(EXIF))) : new Map<number, Value>();
  const gpsAt = num(ifd0.get(IFD0.gps));
  const gps = gpsAt ? tiff.directory(gpsAt, new Set(Object.values(GPS))) : new Map<number, Value>();
  const location = gpsLocation(gps);
  const flash = num(exif.get(EXIF.flash));
  const colour = num(exif.get(EXIF.colourSpace));
  return {
    capture: assign({}, {
      takenAt: withOffset(exif.get(EXIF.dateTimeOriginal), exif.get(EXIF.offsetTimeOriginal)),
      digitizedAt: withOffset(exif.get(EXIF.dateTimeDigitized), exif.get(EXIF.offsetTimeDigitized)),
      make: str(ifd0.get(IFD0.make)),
      model: str(ifd0.get(IFD0.model)),
      lensMake: str(exif.get(EXIF.lensMake)),
      lensModel: str(exif.get(EXIF.lensModel)),
      iso: num(exif.get(EXIF.iso)),
      exposureTime: num(exif.get(EXIF.exposureTime)),
      fNumber: num(exif.get(EXIF.fNumber)),
      focalLength: num(exif.get(EXIF.focalLength)),
      focalLength35mm: num(exif.get(EXIF.focalLength35mm)),
      flashFired: flash === undefined ? undefined : (flash & 1) === 1,
      orientation: num(ifd0.get(IFD0.orientation)),
      colourSpace: colour === undefined ? undefined : COLOUR_SPACES[colour],
    }),
    file: assign({}, { width: num(exif.get(EXIF.pixelWidth)), height: num(exif.get(EXIF.pixelHeight)) }),
    software: assign({}, {
      name: str(ifd0.get(IFD0.software)),
      modifiedAt: withOffset(ifd0.get(IFD0.dateTime), exif.get(EXIF.offsetTime)),
    }),
    location,
    hadLocation: gps.has(GPS.latitude) || gps.has(GPS.longitude),
  };
}
