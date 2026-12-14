import React from 'react';
import { View } from 'react-native';

import { spacing } from '../../config/theme';
import { documentPickerAvailable, documentUploadHint } from '../../services/documentPicker';
import { PoaUploadActions } from '../ProofOfAddressParts';
import { documentTileCapture } from '../../lib/supportingDocumentTiles';
import { useTheme } from '../../components/runtime';
import { UiText } from '../../components/Typography';
import { uploadedPreview } from '../../components/UploadedDocumentPage';
import { UploadedDocumentCard } from '../../components/UploadedDocumentCard';
import { displayFileName } from '../../lib/display-file-name';
import { businessDocumentsCopy } from './copy';
import { useText } from '../../i18n/useText';
import { PendingPhotoCard } from '../../components/PendingPhotoCard';
import type { PendingPhoto } from '../../lib/photoSave';

// ---------------------------------------------------------------------------
// The one upload a group needs: proof of address's two tiles, "Take a photo"
// (the SDK's camera) and "Upload a file" (the source sheet without the
// camera; 2026-12-12), then the file it holds with Replace and Remove.
// The applicant never names the document; the server reads it after
// submission. Mirrors the web SDK's business-documents/DocumentDropZone (a
// phone has nothing to drag, so the area only takes a tap).
// ---------------------------------------------------------------------------

const sizeLabel = (bytes: number | undefined): string | null =>
  bytes == null
    ? null
    : bytes >= 1024 * 1024
      ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export function DocumentUploadCard({
  title,
  fileName,
  size,
  previewUri,
  isPdf,
  mediaId = null,
  uploading,
  pendingPhoto = null,
  onRetryPhoto,
  onRetakePhoto,
  onChoose,
  onTakePhoto,
  onUpload,
  onReplace,
  onRemove,
}: {
  /** The group, for labels read out with the controls. */
  title: string;
  fileName: string | null;
  size?: number;
  previewUri: string | null;
  isPdf: boolean;
  /** The upload's id, so a restored one shows its picture from the server (lib/restoredMedia.ts). */
  mediaId?: string | null;
  uploading: boolean;
  /** A photo just taken for the group, shown while it is saved (lib/photoSave.ts). */
  pendingPhoto?: PendingPhoto | null;
  onRetryPhoto?: () => void;
  onRetakePhoto?: () => void;
  /** Open the source sheet (library, camera, files). */
  onChoose: () => void;
  /** "Take a photo": the SDK's own camera. Default onChoose. */
  onTakePhoto?: () => void;
  /** "Upload a file": the source sheet without the camera. Default onChoose. */
  onUpload?: () => void;
  onReplace: () => void;
  onRemove: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const COPY = businessDocumentsCopy(t);

  if (pendingPhoto) {
    return (
      <PendingPhotoCard
        pending={pendingPhoto}
        label={title}
        onRetry={() => onRetryPhoto?.()}
        onRetake={() => onRetakePhoto?.()}
      />
    );
  }

  if (fileName !== null && !uploading) {
    const kb = sizeLabel(size);
    // Proof of address's own uploaded card (components/UploadedDocumentCard;
    // user, 2026-12-12): the ticked page, the file's name, its size under it,
    // Replace and Remove as its foot.
    return (
      <UploadedDocumentCard
        preview={uploadedPreview(previewUri, isPdf)}
        mediaId={mediaId}
        fileName={displayFileName(fileName) ?? title}
        label={title}
        // The group is the panel's own heading: the line under the name says the size.
        detail={
          kb ? (
            <UiText variant="bodySmall" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
              {kb}
            </UiText>
          ) : null
        }
        replaceLabel={COPY.replaceLabel(title)}
        removeLabel={COPY.removeLabel(title)}
        onReplace={onReplace}
        onRemove={onRemove}
      />
    );
  }

  // Two ways in, side by side, as proof of address and the supporting
  // documents have them (user, 2026-12-12): the SDK's own camera and the
  // source sheet without it. The company documents ask with no capture
  // setting, so both show (lib/supportingDocumentTiles documentTileCapture).
  return (
    <View style={{ gap: spacing.sm }}>
      <PoaUploadActions
        capture={documentTileCapture(undefined)}
        uploading={uploading}
        uploadingLabel={COPY.uploading}
        fileHint={documentPickerAvailable() ? t('proofOfAddress.action.fileHint') : t('proofOfAddress.action.fileHint.photos')}
        onCamera={onTakePhoto ?? onChoose}
        onFile={onUpload ?? onChoose}
      />
      {/* What the upload takes, under both. */}
      {!uploading ? (
        <UiText variant="bodySmall" color={colors.textMuted} style={{ paddingHorizontal: spacing.xs }}>
          {documentUploadHint(undefined, t)}
        </UiText>
      ) : null}
    </View>
  );
}
