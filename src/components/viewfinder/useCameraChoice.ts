import { useCallback, useMemo, useState } from 'react';
import { useCameraDevices, type CameraDevice } from 'react-native-vision-camera';

import { useBackCamera } from './useBackCamera';
import { useText } from '../../i18n/useText';
import {
  cameraOptions,
  cameraToOpen,
  chosenCameraId,
  rememberCamera,
  type CameraOption,
} from '../../lib/camera-choice';

/** What the document camera's "Select camera" control needs. */
export interface CameraChoice {
  options: CameraOption[];
  currentId: string | null;
  onChoose: (id: string) => void;
}

/**
 * The document camera's device: the one the person picked from "Select
 * camera" this session, else the back camera with a torch (useBackCamera.ts),
 * and the list to pick from.
 */
export function useCameraChoice(): { device: CameraDevice | undefined; choice: CameraChoice } {
  const t = useText();
  const devices = useCameraDevices();
  const backCamera = useBackCamera();
  const [chosenId, setChosenId] = useState<string | null>(chosenCameraId);
  const device = cameraToOpen(devices, chosenId, backCamera);
  const options = useMemo(() => cameraOptions(devices, t), [devices, t]);
  const onChoose = useCallback((id: string) => {
    rememberCamera(id);
    setChosenId(id);
  }, []);
  return { device, choice: { options, currentId: device?.id ?? null, onChoose } };
}
