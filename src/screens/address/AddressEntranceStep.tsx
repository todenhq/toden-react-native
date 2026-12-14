import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { spacing } from '../../config/theme';
import { useFlowState, useVerificationStore, useTheme } from '../../components/runtime';
import { UiText } from '../../components/Typography';
import { UiButton } from '../../components/UiButton';
import { MediaSourceSheet } from '../../components/MediaSourceSheet';
import { PhotoCamera } from '../../components/PhotoCamera';
import { photoCopy } from '../../components/viewfinder/photoMode';
import { StickyActions } from '../../components/StickyActions';
import { withRetry } from '../../services/retry';
import { addressVendorsStubbed } from '../../lib/address-flow';
import { streetViewFrameUrlOf } from '../../lib/map-frame';
import { useAddressPhotoAttach, type AddressPhotoPick } from '../useAddressPhotoAttach';
import { useAddressFlow } from './use-address-flow';
import { EntranceDropzone } from './EntranceDropzone';
import { EntrancePlaceholder } from './EntranceFraming';
import { FramedStreetView } from './FramedStreetView';
import { useText } from '../../i18n/useText';
import { recordUploadFailure } from '../../lib/step-log';
import { useUploadErrorSheet } from '../../components/UploadErrorSheet';

/**
 * The entrance step: Street View FIRST — it opens automatically wherever
 * Google has photographed the street, because framing beats fumbling for a
 * camera — and the applicant's own photo is the fallback (no coverage, or
 * they skip). Capturing a frame advances straight to review. The panorama
 * reaches a phone the way the map does: the hosted /embed/street-view page in
 * a WebView on the app grant (FramedStreetView). Mirrors the web and Flutter
 * AddressEntranceStep.
 */
export function AddressEntranceStep(): React.ReactElement | null {
  const store = useVerificationStore();
  const flow = useAddressFlow();
  const mapsFrameUrl = useFlowState((s) => s.serverConfig.mapsFrameUrl ?? null);
  const vendorsStubbed = addressVendorsStubbed({
    environment: useFlowState((s) => s.serverConfig.environment ?? null),
  });
  const svFrameUrl = mapsFrameUrl ? streetViewFrameUrlOf(mapsFrameUrl) : null;
  // Street View can be shown: offered by the flow, a pin to look from, and
  // either the sandbox stand-in or a framed page to load.
  const streetView = flow.streetViewOffered && Boolean(flow.pin) && (vendorsStubbed || Boolean(svFrameUrl));
  const [mode, setMode] = useState<'framing' | 'photo'>(() => (streetView ? 'framing' : 'photo'));
  const [skipped, setSkipped] = useState(false);
  const framing = mode === 'framing' && streetView && Boolean(flow.pin);

  // The sheet header describes the framing while it is up, the photo after.
  useEffect(() => {
    store.getState().setAddressEntranceFraming(framing);
    return () => store.getState().setAddressEntranceFraming(false);
  }, [framing, store]);

  // Fell back to the photo with the photo input off: nothing left to capture
  // here, carry on. (The never-offered case is `recoverAddressStep`'s.)
  const { goNext } = flow;
  const emptyAfterFallback = !framing && flow.streetViewOffered && flow.photoMode === 'off';
  useEffect(() => {
    if (emptyAfterFallback) goNext();
  }, [emptyAfterFallback, goNext]);

  // Nothing to capture at all: this step is absent from the flow, and the
  // address flow's own recovery moves the applicant, not this screen.
  if (flow.photoMode === 'off' && !flow.streetViewOffered) return null;

  if (framing && flow.pin) {
    const svRequired = flow.cfg?.streetView === 'required';
    const toPhoto = (wasSkip: boolean) => {
      setSkipped(wasSkip);
      setMode('photo');
    };
    if (vendorsStubbed) {
      return <EntrancePlaceholder hideSkip={svRequired} onSkip={() => toPhoto(true)} onUse={() => flow.goNext()} />;
    }
    return (
      <FramedStreetView
        frameUrl={svFrameUrl!}
        pin={flow.pin}
        hideSkip={svRequired}
        onCaptured={(frame) => {
          const current = store.getState().address;
          if (current) store.getState().setAddress({ ...current, streetView: frame });
          flow.goNext();
        }}
        onSkip={() => toPhoto(true)}
        onUnavailable={() => toPhoto(false)}
      />
    );
  }
  if (emptyAfterFallback) return null;
  return <EntrancePhoto flow={flow} skipped={skipped} />;
}

/** The photo half, split so the framing branch above stays hook-free. */
function EntrancePhoto({
  flow,
  skipped,
}: {
  flow: ReturnType<typeof useAddressFlow>;
  skipped: boolean;
}): React.ReactElement {
  const store = useVerificationStore();
  const { colors } = useTheme();
  const t = useText();
  const photoId = useFlowState((s) => s.mediaIds.addressPhoto);
  const previewUri = useFlowState((s) => s.addressPhotoPreview);
  const { pickPhoto, setError } = flow;
  // A photo that did not reach us opens the upload error sheet; Try again
  // sends the same photo, Choose another file opens the library.
  const uploadError = useUploadErrorSheet();
  const showUploadError = uploadError.show;
  const uploadRef = useRef<(pick: AddressPhotoPick) => Promise<void>>(async () => undefined);
  const chooseRef = useRef<() => void>(() => undefined);

  const upload = useCallback(
    async (photo: AddressPhotoPick) => {
      const { uri, mimeType, name, capture } = photo;
      // The photo arrives already resized and re-encoded by
      // useAddressPhotoAttach, which judged the size cap on that.
      await pickPhoto(
        () =>
          withRetry(() => store.getState().api.upload({ uri, type: mimeType, name }, 'address_photo', { capture })).catch((err: unknown) => {
            recordUploadFailure('address_photo');
            showUploadError(err, { retry: () => void uploadRef.current(photo), chooseAnother: () => chooseRef.current() });
            throw err;
          }),
        uri,
      );
    },
    [pickPhoto, store, showUploadError],
  );
  uploadRef.current = upload;

  // Busy while the picked photo is shrunk, before the upload itself starts.
  const [preparing, setPreparing] = useState(false);
  const { pick, sheetOpen, closeSheet, choosePhoto, takePhoto, photoCamera } = useAddressPhotoAttach(
    upload,
    setError,
    setPreparing,
  );
  chooseRef.current = () => void choosePhoto();
  const busy = flow.uploading || preparing;

  const uploaded = Boolean(photoId);
  const required = flow.photoMode === 'required';

  return (
    <StickyActions
      actions={
        <UiButton
          label={uploaded || required ? t('common.continue') : t('address.entrance.continueWithoutPhoto')}
          disabled={busy || (required && !uploaded)}
          onPress={() => flow.goNext()}
        />
      }
    >
      <MediaSourceSheet
        open={sheetOpen}
        onClose={closeSheet}
        title={t('address.photo.sheetTitle')}
        options={[
          { icon: 'camera', label: t('proofOfAddress.action.camera'), caption: t('address.photo.takeCaption'), onPress: () => void takePhoto() },
          { icon: 'image', label: t('address.photo.library'), caption: t('address.photo.libraryCaption'), onPress: () => void choosePhoto() },
        ]}
      />

      {uploadError.sheet}

      {/* "Take a photo": the SDK's own camera, without the scan. Upload is the
          photo library, as the sheet's other option. */}
      <PhotoCamera
        {...photoCamera}
        title={photoCopy(t).entranceTitle}
        instruction={photoCopy(t).fitEntrance}
        onUpload={() => void choosePhoto()}
      />

      {skipped ? (
        <UiText variant="bodySmall" color={colors.textSecondary} style={{ marginBottom: spacing.sm }}>
          {t('address.entrance.skipped')}
        </UiText>
      ) : null}

      <EntranceDropzone
        uploaded={uploaded}
        uploading={busy}
        previewUri={previewUri}
        required={required}
        onPick={() => pick()}
        onRemove={flow.removePhoto}
      />

      {flow.error ? (
        <UiText variant="bodySmall" color={colors.error} style={{ marginTop: spacing.sm }}>
          {flow.error}
        </UiText>
      ) : null}
    </StickyActions>
  );
}
