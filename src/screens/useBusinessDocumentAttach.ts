import { useCallback, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';

import type { ResolvedBusinessDocumentType } from '../config/businessSteps';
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
// Getting a company document off the device — the business-documents step's
// twin of usePoaAttach (extracted from BusinessDocumentsStep, 200-line rule).
// Three sources, one shape handed to the step's uploader. A photo is resized
// and re-encoded FIRST and the shared caps are judged on what is sent (a
// camera still is often over 5 MB as taken; see services/pickedPhoto). A PDF
// is judged as chosen (images 5 MB, PDFs 15 MB). The uploader gets the
// prepared file and must not re-encode it.
// ---------------------------------------------------------------------------

/**
 * The minimum a slot must carry for this hook: it reads the label for error
 * copy and hands the slot straight back to the caller's uploader. Generalised
 * so the supporting-documents step shares this picker rather than owning a
 * second copy of three file sources and their size/MIME rules.
 */
export interface AttachableSlot {
  key: string;
  label: string;
}

export type AttachBusinessDocument<S extends AttachableSlot = ResolvedBusinessDocumentType> = (
  slot: S,
  uri: string,
  mimeType: string | undefined,
  name: string,
  /** The SDK's camera took it, or the person picked the file. */
  capture: UploadCapture,
  /** Size in bytes, when the picker reports it. */
  size?: number,
) => Promise<boolean>;

type Pick<S extends AttachableSlot> = (slot: S) => Promise<void>;

export function useBusinessDocumentAttach<S extends AttachableSlot = ResolvedBusinessDocumentType>(
  attach: AttachBusinessDocument<S>,
  setError: (message: string) => void,
  /** The slot whose photo is being shrunk (null when done), so the card can
   *  show it is busy: a 48 MP still takes a moment. */
  onPreparing?: (slot: S | null) => void,
): {
  takePhoto: Pick<S>;
  choosePhoto: Pick<S>;
  chooseFile: Pick<S>;
  /** The slot the SDK's camera was last opened for, or null. */
  cameraSlot: S | null;
  /** Spread onto the step's PhotoCamera (its title is the slot's label). */
  photoCamera: { open: boolean; onDismiss: () => void; onPhoto: (photo: CapturedPhoto) => void };
  /** The camera photo shown while it is saved behind it, or after its save failed; keyed by slot. */
  pendingPhoto: PendingPhoto | null;
  /** The same photo again, after a failed save. */
  retryPhoto: () => void;
  /** Drop the failed photo and open the camera again for its slot. */
  retakePhoto: () => void;
  /** Forget the photo (its document was removed). */
  discardPhoto: () => void;
} {
  const t = useText();
  const tooLarge = useCallback(
    (mime: string | undefined, size: number | undefined): boolean => {
      const message = uploadSizeError(mime, size, t);
      if (message) setError(message);
      return message !== null;
    },
    [setError, t],
  );

  // Shrink a photo, then judge it. The slot key names it: camera and library
  // assets carry generated names, the slot key says what the file IS.
  const attachPhoto = useCallback(
    async (slot: S, photo: PickedPhoto, name: string, capture: UploadCapture): Promise<boolean> => {
      onPreparing?.(slot);
      const prepared = await preparePickedPhoto(photo, documentPhotoPreparers).finally(() =>
        onPreparing?.(null),
      );
      if (tooLarge(prepared.mimeType, prepared.size)) return false;
      return attach(slot, prepared.uri, prepared.mimeType, name, capture, prepared.size);
    },
    [attach, onPreparing, tooLarge],
  );

  // The SDK's own camera (PhotoCamera), rendered by the step for this slot; it
  // owns the permission ask. The slot outlives `open`, so the title holds while
  // the camera fades and the photo still finds its slot after it has started
  // to close.
  const [cameraSlot, setCameraSlot] = useState<S | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const cameraSlotRef = useRef<S | null>(null);
  const takePhoto = useCallback<Pick<S>>(async (slot) => {
    cameraSlotRef.current = slot;
    setCameraSlot(slot);
    setCameraOpen(true);
  }, []);
  const dismissCamera = useCallback(() => setCameraOpen(false), []);
  // A camera photo is shown at once and saved behind its preview
  // (lib/photoSave.ts); the library and files keep their own wait.
  const photoSave = usePhotoSave();
  const cameraPhoto = useCallback(
    (photo: CapturedPhoto) => {
      const slot = cameraSlotRef.current;
      if (slot) photoSave.start(slot.key, photo, (taken) => attachPhoto(slot, taken, `${slot.key}.jpg`, 'camera'));
    },
    [attachPhoto, photoSave],
  );
  const retakePhoto = useCallback(() => {
    photoSave.discard();
    if (cameraSlotRef.current) setCameraOpen(true);
  }, [photoSave]);

  const choosePhoto = useCallback<Pick<S>>(
    async (slot) => {
      // The library's EXIF too, for the photo's own details (lib/file-metadata).
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, exif: true });
      const asset = result.canceled ? undefined : result.assets[0];
      if (asset) await attachPhoto(slot, asset, `${slot.key}.jpg`, 'upload');
    },
    [attachPhoto],
  );

  const chooseFile = useCallback<Pick<S>>(
    async (slot) => {
      const picker = loadDocumentPicker();
      if (!picker) {
        setError(t('business.documents.errorNoFilePicker'));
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
        setError(t('business.documents.errorFileTypeChoose'));
        return;
      }
      // An image from Files is shrunk like any photo; a PDF goes as chosen.
      if (!isPdfMime(asset.mimeType)) {
        const photo = { uri: asset.uri, mimeType: asset.mimeType, fileSize: asset.size };
        await attachPhoto(slot, photo, asJpegName(asset.name ?? slot.key), 'upload');
        return;
      }
      if (tooLarge(asset.mimeType, asset.size)) return;
      await attach(slot, asset.uri, asset.mimeType, asset.name ?? slot.key, 'upload', asset.size);
    },
    [attach, attachPhoto, setError, tooLarge, t],
  );

  return {
    takePhoto,
    choosePhoto,
    chooseFile,
    cameraSlot,
    photoCamera: { open: cameraOpen, onDismiss: dismissCamera, onPhoto: cameraPhoto },
    pendingPhoto: photoSave.pending,
    retryPhoto: photoSave.retry,
    retakePhoto,
    discardPhoto: photoSave.discard,
  };
}
