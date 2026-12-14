// The silent front-camera frame's own details (lib/file-metadata/still.ts):
// read from the still the camera wrote, before the re-encode strips them, with
// the moment taken and the camera's facing filling what the file leaves out.
// Synthetic EXIF only (./syntheticExif); the file system is faked.
import { readFileSync } from 'fs';
import { join } from 'path';

import { syntheticJpeg } from './syntheticExif';

const files = new Map<string, Uint8Array>();

jest.mock('../lib/native-module-present', () => ({ nativeModulePresent: () => true }));
jest.mock(
  'expo-file-system',
  () => ({
    File: class {
      constructor(private readonly uri: string) {}
      open() {
        const bytes = files.get(this.uri);
        if (!bytes) throw new Error('missing');
        return { size: bytes.length, readBytes: (n: number) => bytes.subarray(0, n), close: () => undefined };
      }
    },
  }),
);

import { cameraFacing, readCameraStillMetadata, stillCaptureFacts } from '../lib/file-metadata/still';
import { sniffImageType } from '../lib/file-metadata/read';

const TAKEN = new Date(2024, 8, 1, 10, 22, 40);

describe('the silent frame\'s details', () => {
  beforeEach(() => files.clear());

  it('reads the camera\'s EXIF from the still it wrote, its own time first, with the facing beside it', async () => {
    files.set('file:///tmp/VisionCamera_1.jpg', syntheticJpeg());
    const details = await readCameraStillMetadata('file:///tmp/VisionCamera_1.jpg', { takenAt: TAKEN, facing: 'front' });
    expect(details?.capture).toMatchObject({ make: 'Synthetic', model: 'Test Phone 1', takenAt: '2024:09:01 10:22:33+01:00', facing: 'front' });
    expect(details?.location).toEqual({ latitude: 0.5, longitude: -0.25, accuracy: 8 });
    expect(details?.file).toMatchObject({ mimeType: 'image/jpeg', sizeBytes: syntheticJpeg().length, extension: 'jpg' });
    expect(JSON.stringify(details)).not.toContain('VisionCamera');
  });

  it('falls back to what the capture knows when the still carries no EXIF or cannot be read', async () => {
    files.set('file:///tmp/VisionCamera_2.jpg', new Uint8Array([0xff, 0xd8, 0xff, 0xd9]));
    const bare = await readCameraStillMetadata('file:///tmp/VisionCamera_2.jpg', { takenAt: TAKEN, facing: 'front' });
    expect(bare?.capture).toEqual({ takenAt: expect.stringMatching(/^2024-09-01T10:22:40[+-]\d\d:\d\d$/), facing: 'front' });
    expect(bare?.file).toMatchObject({ mimeType: 'image/jpeg', sizeBytes: 4 });

    const missing = await readCameraStillMetadata('file:///tmp/gone.heic', { takenAt: TAKEN, facing: null });
    expect(missing?.capture).toEqual({ takenAt: expect.stringMatching(/^2024-09-01T10:22:40/) });
  });

  it('knows the camera\'s facing, an HEIC still by its bytes, and drops a time that is not one', () => {
    expect(cameraFacing('front')).toBe('front');
    expect(cameraFacing('unspecified')).toBeNull();
    expect(sniffImageType(new Uint8Array([0, 0, 0, 24, ...'ftypheic'].map((c) => (typeof c === 'string' ? c.charCodeAt(0) : c))))).toBe('image/heic');
    expect(stillCaptureFacts({ takenAt: new Date('not a date'), facing: 'back' })).toEqual({ capture: { takenAt: undefined, facing: 'back' } });
  });

  it('is read before the re-encode and kept for the frame\'s upload', () => {
    const source = readFileSync(join(__dirname, '../screens/document/SilentFrontCapture.tsx'), 'utf8');
    const read = source.indexOf('readCameraStillMetadata(still');
    const encode = source.indexOf('compressSelfieImage(still)');
    expect(read).toBeGreaterThan(0);
    expect(encode).toBeGreaterThan(read);
    expect(source.indexOf('rememberFileMetadata(jpeg, details)')).toBeGreaterThan(encode);
  });
});
