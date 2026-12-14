import { readFileSync } from 'fs';
import { join } from 'path';
import { neutralZoom } from '../lib/camera-zoom';

// A combined iPhone camera whose widest lens is the ultra wide opens at its
// first switch-over (the wide lens, shown as 1x), not at 0.5x (2026-12-11).
describe('the zoom a camera opens at', () => {
  it('is the wide lens on a triple, dual wide or quad camera', () => {
    expect(neutralZoom({ type: 'triple', zoomLensSwitchFactors: [2, 6] })).toBe(2);
    expect(neutralZoom({ type: 'dual-wide', zoomLensSwitchFactors: [2] })).toBe(2);
    expect(neutralZoom({ type: 'quad', zoomLensSwitchFactors: [2, 4, 8] })).toBe(2);
  });

  it('is left alone on a dual (wide and telephoto), a single lens, or a device that reports nothing', () => {
    expect(neutralZoom({ type: 'dual', zoomLensSwitchFactors: [2] })).toBeUndefined();
    expect(neutralZoom({ type: 'wide-angle', zoomLensSwitchFactors: [] })).toBeUndefined();
    expect(neutralZoom({ type: 'triple', zoomLensSwitchFactors: [] })).toBeUndefined();
    expect(neutralZoom(null)).toBeUndefined();
  });

  it('is applied by every back camera: documents, photos and the MRZ scanner', () => {
    for (const rel of ['components/CameraViewfinder.tsx', 'components/viewfinder/PhotoViewfinder.tsx', 'screens/MrzScanView.tsx']) {
      expect(readFileSync(join(__dirname, '..', rel), 'utf8')).toContain('zoom={neutralZoom(device)}');
    }
  });
});
