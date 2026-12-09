import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { BusinessDocumentSlot } from './BusinessDocumentSlot';
import { SignedSignatureRow } from './SignedSignatureRow';
import { SupportingDocumentSignature } from './SupportingDocumentSignature';
import type { SignatureDrawing } from '../lib/signature';
import { DocumentMarker, DocumentReads, DocumentStatePill } from './supportingDocumentParts';
import { useText } from '../i18n/useText';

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
  error = null,
  onPick,
  onRemove,
  capture = 'upload',
  drawn = false,
  onSign,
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
  error?: string | null;
  onPick: () => void;
  onRemove: () => void;
  /** How it is provided: a file, a signature drawn on screen, or either. */
  capture?: 'upload' | 'draw' | 'draw_or_upload' | 'camera' | 'file';
  /** The provided document was signed on screen. */
  drawn?: boolean;
  onSign?: (drawing: SignatureDrawing) => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  // Where the workflow offers both, the pad comes first: it is the shorter way.
  const [uploadInstead, setUploadInstead] = useState(false);
  const signing =
    (capture === 'draw' || capture === 'draw_or_upload') && !uploadInstead && fileName === null && onSign !== undefined;
  const done = fileName !== null && !uploading;
  // What was signed, kept so it can be shown once saved and reopened by Edit.
  // It lives only as long as this screen: a resumed session shows the pen mark.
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
            <UiText variant="heading3">{label}</UiText>
            {description ? (
              <UiText variant="bodySmall" color={colors.textSecondary} style={{ marginTop: 2 }}>
                {description}
              </UiText>
            ) : null}
          </View>
          <View style={{ width: spacing.sm }} />
          <DocumentStatePill required={required} />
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
        {signing ? (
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
            label={label}
            // Edit reopens the pad with the signature in it.
            onEdit={onRemove}
            onRemove={() => {
              setSigned(null);
              onRemove();
            }}
          />
        ) : (
          <BusinessDocumentSlot
            label={label}
            required={required}
            fileName={drawn && fileName !== null ? t('supportingDocuments.signature.saved') : fileName}
            uploading={uploading}
            previewUri={previewUri}
            isPdf={isPdf}
            onPick={onPick}
            onRemove={onRemove}
            compact
          />
        )}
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
