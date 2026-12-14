import {
  cameraLabel,
  cameraOptions,
  cameraToOpen,
  chosenCameraId,
  offersCameraChoice,
  rememberCamera,
  type ChoosableCamera,
} from '../lib/camera-choice';
import { defaultText as t } from '../i18n/translate';

// The document camera's "Select camera" list (lib/camera-choice.ts).

const cam = (id: string, position: string, type: string, localizedName = ''): ChoosableCamera => ({
  id,
  position,
  type,
  localizedName,
});

/** A three-lens phone as VisionCamera lists it, in no particular order. */
const PRO_PHONE = [
  cam('front', 'front', 'wide-angle'),
  cam('tele', 'back', 'telephoto'),
  cam('triple', 'back', 'triple'),
  cam('wide', 'back', 'wide-angle'),
  cam('ultra', 'back', 'ultra-wide-angle'),
  cam('dual', 'back', 'dual'),
  cam('lidar', 'back', 'lidar-depth'),
  cam('face-id', 'front', 'true-depth'),
];

describe('the camera list', () => {
  it('names every camera in words, the main back camera first and the front last', () => {
    expect(cameraOptions(PRO_PHONE, t)).toEqual([
      { id: 'wide', label: 'Back camera' },
      { id: 'dual', label: 'Back dual camera' },
      { id: 'triple', label: 'Back triple camera' },
      { id: 'ultra', label: 'Back ultra wide camera' },
      { id: 'tele', label: 'Back telephoto camera' },
      { id: 'front', label: 'Front camera' },
    ]);
  });

  it('leaves out depth sensors where their side has a camera, but keeps a lone one', () => {
    const ids = cameraOptions(PRO_PHONE, t).map((o) => o.id);
    expect(ids).not.toContain('lidar');
    expect(ids).not.toContain('face-id');
    expect(cameraOptions([cam('wide', 'back', 'wide-angle'), cam('face-id', 'front', 'true-depth')], t)).toHaveLength(2);
  });

  it('numbers cameras that would read the same, as a phone without lens types lists them', () => {
    const android = [cam('0', 'back', 'unknown'), cam('1', 'front', 'unknown'), cam('2', 'back', 'unknown')];
    expect(cameraOptions(android, t).map((o) => o.label)).toEqual(['Back camera 1', 'Back camera 2', 'Front camera']);
  });

  it('names an external camera by its own name, else plainly', () => {
    expect(cameraLabel(cam('usb', 'external', 'external', 'Desk Camera'), t)).toBe('Desk Camera');
    expect(cameraLabel(cam('usb', 'external', 'external'), t)).toBe('External camera');
  });

  it('offers a choice only with two cameras or more', () => {
    expect(offersCameraChoice(cameraOptions(PRO_PHONE, t))).toBe(true);
    expect(offersCameraChoice(cameraOptions([cam('wide', 'back', 'wide-angle')], t))).toBe(false);
  });
});

describe('the camera opened', () => {
  afterEach(() => rememberCamera(null));

  it('is the chosen one while the phone still offers it, else the SDK’s own pick', () => {
    const fallback = PRO_PHONE[3];
    expect(cameraToOpen(PRO_PHONE, 'ultra', fallback)?.id).toBe('ultra');
    expect(cameraToOpen(PRO_PHONE, 'gone', fallback)?.id).toBe('wide');
    expect(cameraToOpen(PRO_PHONE, null, fallback)?.id).toBe('wide');
  });

  it('is remembered for the rest of the session', () => {
    expect(chosenCameraId()).toBeNull();
    rememberCamera('tele');
    expect(chosenCameraId()).toBe('tele');
  });
});
