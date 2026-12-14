// Synthetic EXIF for the file-metadata tests: a big-endian TIFF block with a
// camera ('Synthetic', 'Test Phone 1'), a date with its offset and a GPS
// position (0.5 N, 0.25 W), built here. No real photo's data.

type Entry = { tag: number; ascii?: string; short?: number; long?: number; rational?: Array<[number, number]> };
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

/** One directory at [start], its large values after it. */
function directory(entries: Entry[], start: number): number[] {
  const sorted = [...entries].sort((a, b) => a.tag - b.tag);
  const size = 2 + sorted.length * 12 + 4;
  const table: number[] = [0, sorted.length];
  const extra: number[] = [];
  for (const e of sorted) {
    let type = 3;
    let count = 1;
    let data: number[];
    if (e.ascii !== undefined) { type = 2; data = [...e.ascii].map((c) => c.charCodeAt(0)).concat(0); count = data.length; }
    else if (e.long !== undefined) { type = 4; data = u32(e.long); }
    else if (e.rational) { type = 5; count = e.rational.length; data = e.rational.flatMap(([a, b]) => [...u32(a), ...u32(b)]); }
    else data = [(e.short ?? 0) >> 8, (e.short ?? 0) & 255];
    table.push(e.tag >> 8, e.tag & 255, 0, type, ...u32(count));
    if (data.length <= 4) table.push(...data, ...new Array(4 - data.length).fill(0));
    else { table.push(...u32(start + size + extra.length)); extra.push(...data); }
  }
  return [...table, 0, 0, 0, 0, ...extra];
}

export function syntheticExif(): Uint8Array {
  const ifd0 = (exifAt: number, gpsAt: number): Entry[] => [
    { tag: 0x010f, ascii: 'Synthetic' }, { tag: 0x0110, ascii: 'Test Phone 1' }, { tag: 0x8769, long: exifAt }, { tag: 0x8825, long: gpsAt },
  ];
  const exif: Entry[] = [{ tag: 0x9003, ascii: '2024:09:01 10:22:33' }, { tag: 0x9011, ascii: '+01:00' }, { tag: 0x8827, short: 64 }];
  const gps: Entry[] = [
    { tag: 1, ascii: 'N' }, { tag: 2, rational: [[0, 1], [30, 1], [0, 1]] },
    { tag: 3, ascii: 'W' }, { tag: 4, rational: [[0, 1], [15, 1], [0, 1]] }, { tag: 0x1f, rational: [[8, 1]] },
  ];
  const firstSize = directory(ifd0(0, 0), 8).length;
  const exifBytes = directory(exif, 8 + firstSize);
  const gpsAt = 8 + firstSize + exifBytes.length;
  const tiff = [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, ...directory(ifd0(8 + firstSize, gpsAt), 8), ...exifBytes, ...directory(gps, gpsAt)];
  return new Uint8Array([...'Exif\0\0'].map((c) => c.charCodeAt(0)).concat(tiff));
}

export function syntheticJpeg(): Uint8Array {
  const block = syntheticExif();
  const length = block.length + 2;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, length >> 8, length & 255, ...block, 0xff, 0xd9]);
}
