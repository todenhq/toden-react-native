import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { UploadedDocumentCard } from '../components/UploadedDocumentCard';
import { uploadedPreview } from '../components/UploadedDocumentPage';
import { SignedSignatureRow } from './SignedSignatureRow';
import { SupportingDocumentSignature } from './SupportingDocumentSignature';
import type { SignatureDrawing } from '../lib/signature';
import { DocumentMarker, DocumentReads } from './supportingDocumentParts';
import { FieldLabel } from '../components/UiField';
import { useText } from '../i18n/useText';
import { PoaUploadActions } from './ProofOfAddressParts';
import { supportingTileCapture } from '../lib/supportingDocumentTiles';
import { documentPickerAvailable, documentUploadHint } from '../services/documentPicker';
import { PendingPhotoCard } from '../components/PendingPhotoCard';
import type { PendingPhoto } from '../lib/photoSave';

// ---------------------------------------------------------------------------
// One requested supporting document: what it is, what it is being taken FOR,
// and the upload that satisfies it.
//
// The middle part is the point. A supporting document is whatever the
// organisation named it, so an upload slot with a title on it tells the
// applicant almost nothing; naming the values that will be read off it says
// what the document is actually for, and is the honest thing to show somebody
// before they hand over a bank statement.
//
// MIRRORS the web SDK's SupportingDocumentCard and the Flutter one. Keep the
// three in step.
// ---------------------------------------------------------------------------

export function SupportingDocumentCard({
  position,
  total,
  label,
  description,
  required,
  reads,
  fileName,
  uploading,
  previewUri = null,
  isPdf = false,
  mediaId = null,
  error = null,
  pendingPhoto = null,
  onRetryPhoto,
  onRetakePhoto,
  onPick,
  onTakePhoto,
  onUpload,
  onRemove,
  capture = 'upload',
  drawn = false,
  onSign,
  sampleAction = null,
}: {
  /** 1-based, so the list reads as a checklist rather than a pile. */
  position: number;
  total: number;
  label: string;
  /** Guidance the organisation wrote: which document, and what it has to show. */
  description: string | null;
  required: boolean;
  /** The named values the server will read off it, in the author's words. */
  reads: readonly string[];
  fileName: string | null;
  uploading: boolean;
  previewUri?: string | null;
  isPdf?: boolean;
  /** The upload's id: a restored one (a signature too) shows its picture from the server. */
  mediaId?: string | null;
  error?: string | null;
  /** A photo just taken for it, shown while it is saved (lib/photoSave.ts). */
  pendingPhoto?: PendingPhoto | null;
  onRetryPhoto?: () => void;
  onRetakePhoto?: () => void;
  onPick: () => void;
  /** "Take a photo": the SDK's own camera, as proof of address. Default onPick. */
  onTakePhoto?: () => void;
  /** "Upload": the photo library or the files app, never the camera. Default onPick. */
  onUpload?: () => void;
  onRemove: () => void;
  /** How it is provided: a file, a signature drawn on screen, or either. */
  capture?: 'upload' | 'draw' | 'draw_or_upload' | 'camera' | 'file';
  /** The provided document was signed on screen. */
  drawn?: boolean;
  onSign?: (drawing: SignatureDrawing) => void;
  /** "Use a sample document", in Sandbox (components/SampleDocumentAction). */
  sampleAction?: React.ReactNode;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  // Where the workflow offers both, the pad comes first: it is the shorter way.
  const [uploadInstead, setUploadInstead] = useState(false);
  const signing =
    (capture === 'draw' || capture === 'draw_or_upload') && !uploadInstead && fileName === null && onSign !== undefined;
  const done = fileName !== null && !uploading;
  // What was signed, kept so it can be shown once saved and reopened by Edit.
  // It lives only as long as this screen: a resumed session shows the saved
  // picture, fetched by its media id (SignedSignatureRow).
  const [signed, setSigned] = useState<SignatureDrawing | null>(null);

  return (
    <View
      accessibilityLabel={label}
      style={{
        marginBottom: spacing.md,
        borderRadius: radius.lg,
        overflow: 'hidden',
        // The chip intro's soft card (2026-12-02): no border, the wells inside
        // it in the page colour. Its state is the tile's (a green check), so
        // the card itself stays one colour.
        backgroundColor: colors.surfaceSoft,
      }}
    >
      <View style={{ padding: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          <DocumentMarker done={done} position={position} total={total} />
          <View style={{ width: spacing.md }} />
          <View style={{ flex: 1, minWidth: 0, paddingTop: 2 }}>
            {/* The SDK's label convention (user decision 2026-12-11): a
                required document's name is plain, spoken "Required"; an
                optional one carries the "Optional" pill beside it. */}
            <FieldLabel
              label={label}
              required={required}
              // The step's own customisable word, "Optional" in English.
              optional={required ? null : t('supportingDocuments.card.optional')}
              variant="heading3"
              gap={0}
            >
              {description ? (
                <UiText variant="bodySmall" color={colors.textSecondary} style={{ marginTop: 2 }}>
                  {description}
                </UiText>
              ) : null}
            </FieldLabel>
          </View>
        </View>

        {reads.length > 0 ? (
          <>
            <View style={{ height: spacing.sm + 4 }} />
            <DocumentReads reads={reads} />
          </>
        ) : null}
      </View>

      <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />

      <View style={{ padding: spacing.sm + 4 }}>
        {pendingPhoto ? (
          <PendingPhotoCard
            pending={pendingPhoto}
            label={label}
            surface={colors.background}
            onRetry={() => onRetryPhoto?.()}
            onRetake={() => onRetakePhoto?.()}
          />
        ) : signing ? (
          <SupportingDocumentSignature
            label={label}
            saving={uploading}
            initial={signed}
            onSave={(drawing) => {
              setSigned(drawing);
              onSign!(drawing);
            }}
            onUploadInstead={capture === 'draw_or_upload' ? () => setUploadInstead(true) : undefined}
          />
        ) : drawn && done ? (
          <SignedSignatureRow
            drawing={signed}
            mediaId={mediaId}
            label={label}
            // Edit reopens the pad with the signature in it.
            onEdit={onRemove}
            onRemove={() => {
              setSigned(null);
              onRemove();
            }}
          />
        ) : fileName === null ? (
          // Two ways in, side by side, as proof of address has them (user,
          // 2026-12-12: "one side should say take a photo, the other one
          // should say upload"): the SDK's own camera and the upload sheet. A
          // camera-only document shows the camera alone, a file-only one the
          // upload alone, full width (lib/supportingDocumentTiles).
          <View style={{ gap: spacing.sm }}>
            <PoaUploadActions
              capture={supportingTileCapture(capture)}
              uploading={uploading}
              uploadingLabel={t('business.documents.uploading')}
              fileHint={
                documentPickerAvailable() ? t('proofOfAddress.action.fileHint') : t('proofOfAddress.action.fileHint.photos')
              }
              onCamera={onTakePhoto ?? onPick}
              onFile={onUpload ?? onPick}
            />
            {/* What the upload takes, under both. */}
            {!uploading && capture !== 'camera' ? (
              <UiText variant="bodySmall" color={colors.textSecondary} style={{ paddingHorizontal: spacing.xs }}>
                {documentUploadHint(undefined, t)}
              </UiText>
            ) : null}
          </View>
        ) : (
          // Proof of address's own uploaded card (components/
          // UploadedDocumentCard; user, 2026-12-12: "the preview should look
          // like the preview from POA"): the ticked page, the file's name, the
          // document under it, Replace and Remove as its foot. On the card's
          // soft surface it takes the page colour.
          <UploadedDocumentCard
            preview={uploadedPreview(previewUri, isPdf)}
            mediaId={mediaId}
            fileName={drawn ? t('supportingDocuments.signature.saved') : fileName}
            label={label}
            detail={
              <UiText variant="bodySmall" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
                {label}
              </UiText>
            }
            removeLabel={t('supportingDocuments.signature.removeLabel', { document: label })}
            onReplace={onPick}
            onRemove={onRemove}
            surface={colors.background}
          />
        )}
        {/* Sandbox only: a sample in place of a file (renders nothing elsewhere).
            Mounted while the card asks for a file; the step pins it in the
            sheet's footer (components/StepFooter). */}
        {/* A signature card offers it too, pad open or not: the sample
            signature fills it (user, 2026-12-12). */}
        {!pendingPhoto && fileName === null ? sampleAction : null}
        {!signing && fileName === null && capture === 'draw_or_upload' && uploadInstead ? (
          <Pressable
            onPress={() => setUploadInstead(false)}
            disabled={uploading}
            accessibilityRole="button"
            style={({ pressed }) => ({
              minHeight: 44,
              justifyContent: 'center',
              alignItems: 'center',
              opacity: uploading ? 0.5 : pressed ? 0.7 : 1,
            })}
          >
            <UiText variant="label" color={colors.primary}>
              {t('supportingDocuments.signature.drawInstead')}
            </UiText>
          </Pressable>
        ) : null}
        {error ? (
          <UiText variant="bodySmall" color={colors.error} style={{ marginTop: spacing.sm }}>
            {error}
          </UiText>
        ) : null}
      </View>
    </View>
  );
}
