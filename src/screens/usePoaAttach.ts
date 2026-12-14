import { useCallback, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';

import { isAcceptedPoaMimeType, POA_ACCEPTED_MIME_TYPES } from '../config/proofOfAddress';
import { isPdfMime, uploadSizeError } from '../config/uploadLimits';
import { loadDocumentPicker } from '../services/documentPicker';
import { documentPhotoPreparers } from '../services/mediaCompress';
import { asJpegName, preparePickedPhoto, type PickedPhoto } from '../services/pickedPhoto';
import type { CapturedPhoto } from '../components/viewfinder/photoMode';
import { useText } from '../i18n/useText';
import type { UploadCapture } from '../services/api-types';
import type { PendingPhoto } from '../lib/photoSave';
import { usePhotoSave } from './usePhotoSave';

// ---------------------------------------------------------------------------
// Getting a proof-of-address document off the device.
//
// The step offers it as the workflow's `proofOfAddress.capture` says: "Take a
// photo" opens the SDK's own camera (PhotoCamera, the full-screen document
// camera without the scan) straight away, and "Upload a file" asks WHERE the
// file is (the photo library, or the files app when `expo-document-picker` is
// in the build) in the SDK's own source sheet.
// ---------------------------------------------------------------------------

/** What the picker handed back, so the screen can preview it. */
export interface PoaPick {
  uri: string;
  mimeType: string | undefined;
  name: string;
  /** The SDK's camera took it, or the person picked the file. */
  capture: UploadCapture;
}

/** Uploads the pick; true when it was stored. */
type UploadFn = (pick: PoaPick) => Promise<boolean>;

export function usePoaAttach(
  upload: UploadFn,
  setError: (message: string) => void,
  /** True while a photo is being shrunk, so the step can show it is busy. */
  onPreparing?: (preparing: boolean) => void,
): {
  pick: () => void;
  sheetOpen: boolean;
  closeSheet: () => void;
  choosePhoto: () => Promise<void>;
  takePhoto: () => Promise<void>;
  chooseFile: () => Promise<void>;
  /** Spread onto the step's PhotoCamera. */
  photoCamera: { open: boolean; onDismiss: () => void; onPhoto: (photo: CapturedPhoto) => void };
  /** The camera photo shown while it is saved behind it, or after its save failed. */
  pendingPhoto: PendingPhoto | null;
  /** The same photo again, after a failed save. */
  retryPhoto: () => void;
  /** Drop the failed photo and open the camera again. */
  retakePhoto: () => void;
} {
  const t = useText();
  // A PDF is judged against the shared caps as chosen (15 MB). A photo is
  // resized and re-encoded FIRST and judged on what is sent (5 MB): a camera
  // still is often over 5 MB as taken (see services/pickedPhoto). The
  // uploader gets the prepared photo and must not re-encode it.
  const tooLarge = useCallback(
    (mime: string | undefined, size: number | undefined): boolean => {
      const message = uploadSizeError(mime, size, t);
      if (message) setError(message);
      return message !== null;
    },
    [setError, t],
  );

  const uploadPhoto = useCallback(
    async (photo: PickedPhoto, name: string, capture: UploadCapture): Promise<boolean> => {
      onPreparing?.(true);
      const prepared = await preparePickedPhoto(photo, documentPhotoPreparers).finally(() =>
        onPreparing?.(false),
      );
      if (tooLarge(prepared.mimeType, prepared.size)) return false;
      return upload({
        uri: prepared.uri,
        mimeType: prepared.mimeType,
        name: asJpegName(name),
        capture,
      });
    },
    [onPreparing, tooLarge, upload],
  );

  // The SDK's own camera, rendered by the step; it owns the permission ask.
  const [cameraOpen, setCameraOpen] = useState(false);
  const takePhoto = useCallback(async () => setCameraOpen(true), []);
  const dismissCamera = useCallback(() => setCameraOpen(false), []);
  // A camera photo is shown at once and saved behind its preview
  // (lib/photoSave.ts); the library and files keep their own wait.
  const photoSave = usePhotoSave();
  const cameraPhoto = useCallback(
    (photo: CapturedPhoto) =>
      photoSave.start('', photo, (taken) => uploadPhoto(taken, 'proof-of-address.jpg', 'camera')),
    [photoSave, uploadPhoto],
  );
  const retakePhoto = useCallback(() => {
    photoSave.discard();
    setCameraOpen(true);
  }, [photoSave]);

  const choosePhoto = useCallback(async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
      // The library's EXIF, for the photo's own details (lib/file-metadata).
      exif: true,
    });
    const asset = result.canceled ? undefined : result.assets[0];
    if (asset) await uploadPhoto(asset, asset.fileName ?? 'proof-of-address.jpg', 'upload');
  }, [uploadPhoto]);

  const chooseFile = useCallback(async () => {
    const picker = loadDocumentPicker();
    if (!picker) {
      setError(t('proofOfAddress.error.noFilePicker'));
      return;
    }
    const result = await picker.getDocumentAsync({
      type: [...POA_ACCEPTED_MIME_TYPES],
      copyToCacheDirectory: true,
      multiple: false,
    });
    const asset = result.canceled ? undefined : result.assets?.[0];
    if (!asset) return;
    // The picker's `type` filter is advisory on some platforms, so what came
    // back is re-checked rather than trusted.
    if (!isAcceptedPoaMimeType(asset.mimeType)) {
      setError(t('proofOfAddress.error.fileType'));
      return;
    }
    // An image from Files is shrunk like any photo; a PDF goes as chosen.
    if (!isPdfMime(asset.mimeType)) {
      const photo = { uri: asset.uri, mimeType: asset.mimeType, fileSize: asset.size };
      await uploadPhoto(photo, asset.name ?? 'proof-of-address.jpg', 'upload');
      return;
    }
    if (tooLarge(asset.mimeType, asset.size)) return;
    await upload({
      uri: asset.uri,
      mimeType: asset.mimeType,
      name: asset.name ?? 'proof-of-address',
      capture: 'upload',
    });
  }, [setError, t, tooLarge, upload, uploadPhoto]);

  // The "where is it?" question is the SDK's own sheet now, not
  // ActionSheetIOS / Alert — both were stock OS dialogs dropped into the
  // middle of a branded flow (and the Android alert didn't even read as a
  // chooser). The hook only owns the STATE; the screen renders the
  // MediaSourceSheet, because a hook can't render.
  const [sheetOpen, setSheetOpen] = useState(false);
  const pick = useCallback(() => setSheetOpen(true), []);
  const closeSheet = useCallback(() => setSheetOpen(false), []);

  return {
    pick,
    sheetOpen,
    closeSheet,
    choosePhoto,
    takePhoto,
    chooseFile,
    photoCamera: { open: cameraOpen, onDismiss: dismissCamera, onPhoto: cameraPhoto },
    pendingPhoto: photoSave.pending,
    retryPhoto: photoSave.retry,
    retakePhoto,
  };
}
