// The TIFF structure EXIF is written in: a header naming the byte order, then
// directories of 12-byte entries. Plain Uint8Array and DataView, no Node APIs
// (the server and the web SDK carry the same file). Every offset is checked.

const TYPE_SIZE: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
const MAX_ENTRIES = 512;

export type Value = string | number | number[];

/** Where the TIFF header starts: at 0, or after an `Exif\0\0` prefix; -1 when neither. */
export function tiffStart(bytes: Uint8Array): number {
  const isTiff = (at: number) =>
    (bytes[at] === 0x49 && bytes[at + 1] === 0x49 && bytes[at + 2] === 0x2a && bytes[at + 3] === 0x00) ||
    (bytes[at] === 0x4d && bytes[at + 1] === 0x4d && bytes[at + 2] === 0x00 && bytes[at + 3] === 0x2a);
  if (bytes.length >= 8 && isTiff(0)) return 0;
  if (bytes.length >= 14 && String.fromCharCode(...bytes.subarray(0, 4)) === 'Exif' && isTiff(6)) return 6;
  return -1;
}

export class TiffView {
  private readonly view: DataView;
  readonly little: boolean;
  constructor(private readonly bytes: Uint8Array, private readonly base: number) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.little = bytes[base] === 0x49;
  }
  private inRange(at: number, length: number): boolean {
    return at >= 0 && at + length <= this.bytes.length;
  }
  u16(offset: number): number | null {
    const at = this.base + offset;
    return this.inRange(at, 2) ? this.view.getUint16(at, this.little) : null;
  }
  u32(offset: number): number | null {
    const at = this.base + offset;
    return this.inRange(at, 4) ? this.view.getUint32(at, this.little) : null;
  }
  /** One directory's entries as tag to first value, only for the tags asked. */
  directory(offset: number, wanted: ReadonlySet<number>): Map<number, Value> {
    const out = new Map<number, Value>();
    const entries = this.u16(offset);
    if (entries === null || entries > MAX_ENTRIES) return out;
    for (let i = 0; i < entries; i++) {
      const entry = offset + 2 + i * 12;
      const tag = this.u16(entry);
      if (tag === null) break;
      if (!wanted.has(tag)) continue;
      const value = this.entryValue(entry);
      if (value !== null) out.set(tag, value);
    }
    return out;
  }
  private entryValue(entry: number): Value | null {
    const type = this.u16(entry + 2);
    const countValue = this.u32(entry + 4);
    if (type === null || countValue === null) return null;
    const size = TYPE_SIZE[type];
    if (!size || countValue === 0) return null;
    const length = size * countValue;
    const at = length <= 4 ? entry + 8 : this.u32(entry + 8);
    if (at === null || !this.inRange(this.base + at, Math.min(length, 4096))) return null;
    return this.read(type, at, countValue);
  }
  private read(type: number, at: number, count: number): Value | null {
    switch (type) {
      case 2: {
        const start = this.base + at;
        const raw = this.bytes.subarray(start, start + Math.min(count, 256));
        const end = raw.indexOf(0);
        return String.fromCharCode(...(end === -1 ? raw : raw.subarray(0, end)));
      }
      case 1:
      case 7:
        return this.bytes[this.base + at] ?? null;
      case 3:
        return this.u16(at);
      case 4:
        return this.u32(at);
      case 9: {
        const v = this.u32(at);
        return v === null ? null : v | 0;
      }
      case 5:
      case 10: {
        const values: number[] = [];
        for (let i = 0; i < Math.min(count, 4); i++) {
          const top = this.u32(at + i * 8);
          const bottom = this.u32(at + i * 8 + 4);
          if (top === null || !bottom) return null;
          values.push(type === 10 ? (top | 0) / (bottom | 0) : top / bottom);
        }
        return values.length === 1 ? values[0]! : values;
      }
      default:
        return null;
    }
  }
}

