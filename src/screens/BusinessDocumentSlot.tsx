import React from 'react';
import { Pressable, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { documentUploadHint } from '../services/documentPicker';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { OptionalTag } from '../components/UiField';
import { Icon } from '../components/Icon';
import { Spinner } from '../components/Spinner';
import { UploadedDocumentPage, uploadedPreview } from '../components/UploadedDocumentPage';
import { useText } from '../i18n/useText';
import { useFlowLanguage } from '../i18n/useFlowLanguage';

// ---------------------------------------------------------------------------
// One business-document upload slot — mirrors the web SDK's
// BusinessDocumentSlot 1:1: empty, it is a dashed full-width tap target
// (upload glyph — a spinner while uploading — label with a red * when
// required, the shared upload hint); filled, a solid card showing what was
// actually picked as proof of address shows it (UploadedDocumentPage: the
// small ticked page, a photo upright and opening the viewer, a PDF or a lost
// preview the tilted page; user, 2026-12-11), the file's name over the slot
// label, and Replace and remove under them. Showing the file back matters: it
// is the only way a user catches "wrong photo from the camera roll" before
// submitting.
// ---------------------------------------------------------------------------

export function BusinessDocumentSlot({
  label,
  description = null,
  required,
  fileName,
  uploading,
  previewUri = null,
  isPdf = false,
  mediaId = null,
  onPick,
  onRemove,
  compact = false,
}: {
  label: string;
  /**
   * Guidance the organisation wrote: which document, and what it has to show.
   * Optional because the business-documents step names a fixed catalogue the
   * applicant already recognises; a supporting document is whatever the org
   * called it, so this is often the only thing that makes it findable.
   */
  description?: string | null;
  required: boolean;
  /** Uploaded file name, when this slot already has a mediaId. */
  fileName: string | null;
  uploading: boolean;
  /** Local URI of the picked image, for the thumbnail (null once remounted). */
  previewUri?: string | null;
  isPdf?: boolean;
  /** The upload's id, so a restored one shows its picture from the server (lib/restoredMedia.ts). */
  mediaId?: string | null;
  /** Open the photo/file source sheet (also serves Replace). */
  onPick: () => void;
  onRemove: () => void;
  /**
   * The slot is the FOOTER of a card that already names the document.
   *
   * So it drops everything the card above it has already said — the label
   * echo, the "Optional" pill, the guidance, and its own bottom margin, and
   * the empty state reads "Upload <document>" rather than repeating the title.
   * Mirrors the Flutter slot's `compact`.
   */
  compact?: boolean;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const { code: language } = useFlowLanguage();

  if (fileName !== null && !uploading) {
    const surface = compact ? colors.background : colors.surfaceSoft;
    return (
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: spacing.md,
          // The chip intro's soft surface (2026-12-02): the page colour inside
          // a card (compact), the soft card colour on the page.
          borderRadius: radius.md,
          backgroundColor: surface,
          padding: spacing.md,
          marginBottom: compact ? 0 : spacing.sm + 4,
        }}
      >
        <UploadedDocumentPage
          preview={uploadedPreview(previewUri, isPdf)}
          mediaId={mediaId}
          name={label}
          ringColor={surface}
        />
        {/* The page is tall, so the name and the actions stack beside it and
            the name keeps the row's width on a narrow phone. */}
        <View style={{ flex: 1, minWidth: 0 }}>
          <UiText variant="label" style={{ fontWeight: '600' }} numberOfLines={2}>
            {fileName}
          </UiText>
          {compact ? null : (
            <UiText variant="bodySmall" color={colors.textMuted} style={{ marginTop: 2 }}>
              {label}
            </UiText>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.xs, marginStart: -spacing.sm }}>
            <Pressable
              onPress={onPick}
              accessibilityRole="button"
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm }}
            >
              <UiText variant="bodySmall" color={colors.primary} style={{ fontWeight: '600' }}>
                {t('business.documents.replace')}
              </UiText>
            </Pressable>
            <Pressable
              onPress={onRemove}
              accessibilityRole="button"
              accessibilityLabel={t('business.documents.removeSlot', { document: label })}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="close" size={16} color={colors.textMuted} />
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  return (
    <Pressable
      onPress={uploading ? undefined : onPick}
      accessibilityRole="button"
      accessibilityState={{ disabled: uploading }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        // No dashed outline (2026-12-02): a soft surface, the upload glyph in
        // the chip intro's round tinted tile.
        borderRadius: radius.md,
        padding: spacing.md,
        marginBottom: compact ? 0 : spacing.sm + 4,
        backgroundColor: pressed ? `${colors.primary}14` : compact ? colors.background : colors.surfaceSoft,
        opacity: uploading ? 0.7 : 1,
      })}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: radius.full,
          backgroundColor: `${colors.primary}24`,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {uploading ? (
          <Spinner size="small" color={colors.primary} />
        ) : (
          <Icon name="upload" size={20} color={colors.primary} />
        )}
      </View>
      <View style={{ width: spacing.md }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        {/* The SDK's label convention (user decision 2026-12-11): a required
            document's name is plain, an optional one carries the "Optional"
            pill; never an asterisk. */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
          <UiText variant="heading3" numberOfLines={2} style={{ flexShrink: 1 }}>
            {compact
              ? // English reads the name mid-sentence in lower case; other languages keep its own case.
                t('business.documents.uploadSlot', { document: language === 'en' ? label.toLowerCase() : label })
              : label}
          </UiText>
          {!required && !compact ? <OptionalTag text={t('business.optional')} /> : null}
        </View>
        {description && !uploading && !compact ? (
          <UiText variant="bodySmall" color={colors.textDark} style={{ marginTop: 2, opacity: 0.75 }}>
            {description}
          </UiText>
        ) : null}
        <UiText variant="bodySmall" color={colors.textSecondary} style={{ marginTop: 2 }}>
          {uploading ? t('business.documents.uploading') : documentUploadHint(undefined, t)}
        </UiText>
      </View>
    </Pressable>
  );
}
