// A file's own details, read on the device before the SDK crops or
// compresses it, and sent with its upload as `fileMetadata`. Synthetic EXIF
// only (./syntheticExif).
import { readExif } from '../lib/file-metadata/exif';
import { mergeFileMetadata, numberOf, valuesFromExifDict } from '../lib/file-metadata/exif-dict';
import { extensionOf, imageMetadataOf } from '../lib/file-metadata/read';
import { rememberFileMetadata, resetFileMetadata } from '../lib/file-metadata/registry';
import { createVerificationApi } from '../services/api';
import { syntheticExif, syntheticJpeg } from './syntheticExif';

describe('the EXIF reader', () => {
  it('reads the camera, the date with its offset and the GPS position from a photo\'s bytes', () => {
    const facts = readExif(syntheticExif());
    expect(facts?.capture).toMatchObject({ make: 'Synthetic', model: 'Test Phone 1', takenAt: '2024:09:01 10:22:33+01:00', iso: 64 });
    expect(facts?.location).toEqual({ latitude: 0.5, longitude: -0.25, accuracy: 8 });
    expect(imageMetadataOf(syntheticJpeg())).toMatchObject({ capture: { make: 'Synthetic' }, hadLocation: true });
  });
});

describe('the photo library\'s EXIF dictionary', () => {
  const ios = {
    DateTimeOriginal: '2024:09:01 10:22:33', OffsetTimeOriginal: '+01:00', ISOSpeedRatings: [64], ExposureTime: 0.008, FNumber: 1.8,
    Flash: 16, ColorSpace: 1, PixelXDimension: 4032, PixelYDimension: 3024, Make: 'Synthetic', Model: 'Test Phone 1',
    GPSLatitude: 0.5, GPSLatitudeRef: 'N', GPSLongitude: 0.25, GPSLongitudeRef: 'W', GPSHPositioningError: 8,
  };

  it('reads iOS\'s set, its GPS position included', () => {
    expect(valuesFromExifDict(ios, true)).toEqual({
      capture: expect.objectContaining({ takenAt: '2024:09:01 10:22:33+01:00', make: 'Synthetic', iso: 64, exposureTime: 0.008, fNumber: 1.8, flashFired: false, colourSpace: 'sRGB' }),
      file: { width: 4032, height: 3024 },
      software: expect.any(Object),
      location: expect.objectContaining({ latitude: 0.5, longitude: -0.25, accuracy: 8 }),
      hadLocation: true,
    });
  });

  it('reads a nested set too, and on Android says a position was there without trusting the bridge\'s value', () => {
    expect(valuesFromExifDict({ '{TIFF}': { Make: 'Synthetic' }, '{GPS}': { Latitude: 1, Longitude: 2 } }, true).location).toMatchObject({ latitude: 1, longitude: 2 });
    const android = valuesFromExifDict({ ...ios, ExposureTime: '1/125' }, false);
    expect(android.location).toBeUndefined();
    expect(android.hadLocation).toBe(true);
    expect(android.capture?.exposureTime).toBe(0.008);
  });

  it('merges with the file\'s own bytes first', () => {
    expect(mergeFileMetadata({ capture: { make: 'Bytes' } }, { capture: { make: 'Dict', model: 'M' } })).toEqual({ capture: { make: 'Bytes', model: 'M' } });
    expect(numberOf('3/2')).toBe(1.5);
    expect(numberOf('x')).toBeUndefined();
    expect(extensionOf('file:///tmp/IMG_0001.HEIC')).toBe('heic');
  });
});

describe('the upload', () => {
  const realFetch = globalThis.fetch;
  const realXhr = (globalThis as { XMLHttpRequest?: unknown }).XMLHttpRequest;

  beforeEach(() => {
    resetFileMetadata();
    (globalThis as { XMLHttpRequest?: unknown }).XMLHttpRequest = class {
      response: Blob | null = null;
      responseType = '';
      onload: (() => void) | null = null;
      open(): void {}
      send(): void {
        this.response = new Blob(['x'], { type: 'image/jpeg' });
        this.onload?.();
      }
    };
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    (globalThis as { XMLHttpRequest?: unknown }).XMLHttpRequest = realXhr;
  });

  async function sentForm(run: (api: ReturnType<typeof createVerificationApi>) => Promise<unknown>): Promise<FormData> {
    const fetchMock = jest.fn(async () => new Response(JSON.stringify({ mediaId: 'm1' }), { status: 200 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    await run(createVerificationApi('https://api.example', 'pk_test_x'));
    return (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as FormData;
  }

  it('sends the details remembered for the compressed file, read from its original', async () => {
    rememberFileMetadata('file:///compressed.jpg', Promise.resolve({ capture: { make: 'Synthetic' }, location: { latitude: 0.5, longitude: -0.25 } }));
    const form = await sentForm((api) => api.upload({ uri: 'file:///compressed.jpg', type: 'image/jpeg' }, 'proof_of_address', { capture: 'upload' }));
    expect(JSON.parse(String(form.get('fileMetadata')))).toEqual({ capture: { make: 'Synthetic' }, location: { latitude: 0.5, longitude: -0.25 } });
  });

  it('sends none for a compressed picked photo whose original was not read', async () => {
    const form = await sentForm((api) => api.upload({ uri: 'file:///other.jpg', type: 'image/jpeg' }, 'proof_of_address', { capture: 'upload' }));
    expect(form.has('fileMetadata')).toBe(false);
  });

  it('never holds the upload back on a read that fails', async () => {
    rememberFileMetadata('file:///broken.jpg', Promise.reject(new Error('unreadable')));
    const form = await sentForm((api) => api.upload({ uri: 'file:///broken.jpg', type: 'image/jpeg' }, 'document_front', { capture: 'camera' }));
    expect(form.has('fileMetadata')).toBe(false);
    expect(form.get('type')).toBe('document_front');
  });
});
