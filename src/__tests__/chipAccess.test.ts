import { readFileSync } from 'fs';
import { join } from 'path';

import { chipAccessRead, chipAccessScan, parseChipAccess, runCaptureChecks, type DocumentCaptureCheckResult } from '../lib/documentCaptureCheck';
import { mrzScanFromAccessKey, type MrzScan } from '../mrz/parse';
import type { DocumentCaptureCheckRequest } from '../services/api-types';
import { createVerificationStore } from '../store/verificationStore';
import type { ResolvedVerificationConfig } from '../types/config';

// ─── The chip's key from the server's capture check ──────────────────────────
//
// The chip step needs the document number and the dates of birth and expiry
// off the photo page. The device reads them from the captured photo, but on a
// hand-held photo that read often misses and the applicant scans the page
// again. Core's capture check reads the zone too (2026-12-01) and, for a
// chip-capable ID with the chip step on, sends the key back as `chipAccess`.
// It stands in for a missed device read, never replaces one, and goes with the
// photo on a retake. Mirrors the Flutter SDK's chip_access_test. Synthetic
// values only.

jest.useFakeTimers();

const KEY = { documentNumber: 'X1234567', dateOfBirth: '900115', dateOfExpiry: '310620' };
const NOW = new Date(Date.UTC(2026, 11, 1));

const body: DocumentCaptureCheckRequest = { mediaId: 'm_front', side: 'front', country: 'NG', idType: 'passport' };

const answered = (chipAccess: unknown, side: 'front' | 'back' = 'front'): DocumentCaptureCheckResult => ({
  side,
  face: true,
  barcode: null,
  ...(parseChipAccess(chipAccess) ? { chipAccess: parseChipAccess(chipAccess)! } : {}),
});

const DEVICE_SCAN: MrzScan = {
  format: 'TD3',
  documentNumber: 'DEVICE01',
  dateOfBirth: '1985-03-02',
  dateOfExpiry: '2030-04-05',
};

const checkedScan = (): MrzScan => chipAccessScan([answered(KEY)], { passport: true, now: NOW })!;

function makeStore(nfc = true) {
  const store = createVerificationStore({
    apiKey: 'pk_test_x',
    country: 'NG',
    metadata: {},
    ...(nfc ? { nfc: { enabled: true } } : {}),
  } as unknown as ResolvedVerificationConfig);
  store.getState().setIdType('passport');
  return store;
}

describe('chipAccess on the capture check answer', () => {
  it('reads a well-formed key off the wire', async () => {
    const [r] = await runCaptureChecks([body], async () => ({ side: 'front', face: true, barcode: null, chipAccess: KEY }));
    expect(r?.chipAccess).toEqual(KEY);
  });

  it('upper-cases and trims the number, which may run past nine', () => {
    expect(parseChipAccess({ ...KEY, documentNumber: ' ab12345678901 ' })?.documentNumber).toBe('AB12345678901');
  });

  it('treats anything malformed as no key at all', async () => {
    const bad: unknown[] = [
      null,
      'X1234567',
      {},
      { ...KEY, documentNumber: '' },
      { ...KEY, documentNumber: 'X1234<<<' },
      { ...KEY, documentNumber: 'X12-4567' },
      { ...KEY, documentNumber: 1234567 },
      { ...KEY, dateOfBirth: '90011' },
      { ...KEY, dateOfBirth: '1990-01-15' },
      { ...KEY, dateOfExpiry: '31062O' },
      { ...KEY, dateOfExpiry: 310620 },
      { documentNumber: 'X1234567', dateOfBirth: '900115' },
    ];
    for (const value of bad) expect(parseChipAccess(value)).toBeNull();
    const [r] = await runCaptureChecks([body], async () =>
      ({ side: 'front', face: true, barcode: null, chipAccess: { ...KEY, dateOfBirth: 'x' } }) as never,
    );
    expect(r).not.toHaveProperty('chipAccess');
  });

  it('leaves an older answer without it unchanged', async () => {
    const [r] = await runCaptureChecks([body], async () => ({ side: 'front', face: true, barcode: null }));
    expect(r).toEqual({ side: 'front', face: true, barcode: null, complete: null, country: null });
  });
});

describe('chipAccessScan', () => {
  it('builds the scan the chip step reads, on the same YYMMDD', () => {
    expect(chipAccessScan([answered(KEY)], { passport: true, now: NOW })).toEqual({
      format: 'TD3',
      documentNumber: 'X1234567',
      dateOfBirth: '1990-01-15',
      dateOfExpiry: '2031-06-20',
    });
  });

  it('reads an ID card as a TD1 zone', () => {
    expect(chipAccessScan([answered(KEY)], { passport: false, now: NOW })?.format).toBe('TD1');
  });

  it('takes the first usable key, usually the front', () => {
    const scan = chipAccessScan(
      [
        answered(null),
        { side: 'front', face: null, barcode: null, chipAccess: { ...KEY, dateOfBirth: '900231' } }, // 31 February
        answered({ ...KEY, documentNumber: 'BACK0001' }, 'back'),
        answered({ ...KEY, documentNumber: 'LATER001' }, 'back'),
      ],
      { passport: true, now: NOW },
    );
    expect(scan?.documentNumber).toBe('BACK0001');
  });

  it('is null when none carried one', () => {
    expect(chipAccessScan([answered(null)], { passport: true, now: NOW })).toBeNull();
    expect(chipAccessScan([], { passport: true, now: NOW })).toBeNull();
  });

  it('refuses a month or day out of range', () => {
    for (const date of ['901315', '900100', '900132']) {
      expect(mrzScanFromAccessKey({ format: 'TD3', ...KEY, dateOfBirth: date }, NOW)).toBeNull();
    }
  });
});

describe('the scan state', () => {
  it('fills an empty slot, so the chip step skips its scan', () => {
    const store = makeStore();
    store.getState().adoptCheckedMrzScan(checkedScan());
    expect(store.getState().mrzScan?.documentNumber).toBe('X1234567');
  });

  it("never overrides the device's own read", () => {
    const store = makeStore();
    store.getState().setMrzScan(DEVICE_SCAN);
    store.getState().adoptCheckedMrzScan(checkedScan());
    expect(store.getState().mrzScan?.documentNumber).toBe('DEVICE01');
  });

  it('is not held when the chip step does not run', () => {
    const store = makeStore(false);
    store.getState().adoptCheckedMrzScan(checkedScan());
    expect(store.getState().mrzScan).toBeNull();
  });

  it('is cleared by a retake, and the next check fills it again', () => {
    const store = makeStore();
    store.getState().adoptCheckedMrzScan(checkedScan());
    store.getState().clearMrzScan();
    expect(store.getState().mrzScan).toBeNull();
    store.getState().adoptCheckedMrzScan(checkedScan());
    expect(store.getState().mrzScan).not.toBeNull();
  });

  it('retaking the back keeps a code read off the front', () => {
    const store = makeStore();
    store.getState().setMrzScan(DEVICE_SCAN, 'front');
    store.getState().clearMrzScan('back');
    expect(store.getState().mrzScan?.documentNumber).toBe('DEVICE01');
    expect(store.getState().mrzScanSide).toBe('front');
  });

  it('retaking the front clears a code read off the front', () => {
    const store = makeStore();
    store.getState().setMrzScan(DEVICE_SCAN, 'front');
    store.getState().clearMrzScan('front');
    expect(store.getState().mrzScan).toBeNull();
    expect(store.getState().mrzScanSide).toBeNull();
  });

  it('retaking the back clears a code read off the back', () => {
    const store = makeStore();
    store.getState().adoptCheckedMrzScan(checkedScan(), 'back');
    expect(store.getState().mrzScanSide).toBe('back');
    store.getState().clearMrzScan('back');
    expect(store.getState().mrzScan).toBeNull();
  });

  it('retaking the front keeps a code read off the kept back', () => {
    const store = makeStore();
    store.getState().adoptCheckedMrzScan(checkedScan(), 'back');
    store.getState().clearMrzScan('front');
    expect(store.getState().mrzScan).not.toBeNull();
  });

  it('a code of unknown side goes on any retake', () => {
    const store = makeStore();
    store.getState().setMrzScan(DEVICE_SCAN);
    expect(store.getState().mrzScanSide).toBeNull();
    store.getState().clearMrzScan('back');
    expect(store.getState().mrzScan).toBeNull();
  });

  it('the checked key carries the side its answer was asked about', () => {
    const read = chipAccessRead([answered(null), answered(KEY, 'back')], { passport: false, now: NOW });
    expect(read?.side).toBe('back');
    expect(read?.scan.documentNumber).toBe('X1234567');
  });

  it('another ID clears a front code too, and its side', () => {
    const store = makeStore();
    store.getState().setMrzScan(DEVICE_SCAN, 'front');
    store.getState().setIdType('nin-slip');
    expect(store.getState().mrzScan).toBeNull();
    expect(store.getState().mrzScanSide).toBeNull();
  });

  it('is cleared by another ID, and kept when the same ID is picked again', () => {
    const store = makeStore();
    store.getState().adoptCheckedMrzScan(checkedScan());
    store.getState().setIdType('passport');
    expect(store.getState().mrzScan).not.toBeNull();
    store.getState().setIdType('nin-slip');
    expect(store.getState().mrzScan).toBeNull();
  });

  it('is cleared by another country', () => {
    const store = makeStore();
    store.getState().setCountry('NG');
    store.getState().setIdType('passport');
    store.getState().adoptCheckedMrzScan(checkedScan());
    store.getState().setCountry('GH');
    expect(store.getState().mrzScan).toBeNull();
  });
});

describe('the document step', () => {
  // Pinned against the source: neither half fails loudly. A key never taken
  // just looks like "the chip step wants a scan"; one kept past a retake fails
  // at the chip with another document in hand.
  const source = readFileSync(join(__dirname, '../screens/DocumentCaptureStep.tsx'), 'utf8');

  it('takes the key once the checks answer', () => {
    const checks = source.indexOf('await runCaptureChecks(');
    const adopt = source.indexOf('store.getState().adoptCheckedMrzScan(checked.scan, checked.side)');
    expect(checks).toBeGreaterThan(-1);
    expect(adopt).toBeGreaterThan(checks);
  });

  const body = (signature: string): string => {
    const start = source.indexOf(signature);
    expect(start).toBeGreaterThan(-1);
    return source.slice(start, source.indexOf('\n  };\n', start));
  };

  it('a retake drops the key only when it came from the retaken side', () => {
    const retake = body('const retake = (side: DocumentCaptureSide)');
    expect(retake).toContain('store.getState().clearMrzScan(side)');
    expect(retake).toContain('mrzReadGenerationRef.current[side] += 1');
  });

  it('taking the whole document again drops the key from either side', () => {
    const again = body('const retakeDocument = () =>');
    expect(again).toContain('store.getState().clearMrzScan()');
    expect(again).toContain('mrzReadGenerationRef.current.back += 1');
  });

  it("a late on-device read of the front is dropped after the front's retake", () => {
    expect(source).toContain('const generation = mrzReadGenerationRef.current.front;');
    expect(source).toContain("if (scan && generation === mrzReadGenerationRef.current.front) setMrzScan(scan, 'front');");
  });
});
