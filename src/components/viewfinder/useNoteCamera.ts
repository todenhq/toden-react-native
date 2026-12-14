import { useEffect } from 'react';
import { Platform } from 'react-native';

import { cameraWireName, type ChoosableCamera } from '../../lib/camera-choice';
import { noteCameraOpened, type CameraRole } from '../../lib/capture-cameras';

/**
 * Whether the system's camera names are the device's own: iOS's are
 * (AVCaptureDevice.localizedName); Android's are not, as CameraX names no camera.
 */
export const SYSTEM_NAMES_CAMERAS = Platform.OS === 'ios';

/**
 * Notes the camera a view opens for its role, so the uploads it takes name it
 * (lib/capture-cameras.ts). Nothing while no device is known.
 */
export function useNoteCamera(role: CameraRole, device: ChoosableCamera | null | undefined): void {
  const name = cameraWireName(device, SYSTEM_NAMES_CAMERAS);
  useEffect(() => {
    if (name) noteCameraOpened(role, name);
  }, [role, name]);
}
