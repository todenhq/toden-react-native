import React from 'react';
import { Pressable, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { documentUploadHint } from '../services/documentPicker';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { Icon } from '../components/Icon';
import { Spinner } from '../components/Spinner';
import { DocumentPreview } from '../components/DocumentPreview';
import { useText } from '../i18n/useText';
import { useFlowLanguage } from '../i18n/useFlowLanguage';

// ---------------------------------------------------------------------------
// One business-document upload slot — mirrors the web SDK's
// BusinessDocumentSlot 1:1: empty, it is a dashed full-width tap target
// (upload glyph — a spinner while uploading — label with a red * when
// required, the shared upload hint); filled, a solid card showing a 48px
// THUMBNAIL of what was actually picked (a muted file tile for PDFs, a check
// when the preview didn't survive a remount — web's exact fallback ladder),
// the file's name over the slot label, Replace, and remove. Showing the file
// back matters — it is the only way a user catches "wrong photo from the
// camera roll" before submitting.
// ---------------------------------------------------------------------------

/** Web parity: UploadedFileThumb is h-12 w-12 rounded-lg (48 / radius 8). */
const THUMB = 48;
/** A photo's card: 48 with its fine ring round it. */
const THUMB_TILE = 52;

function UploadedThumb({
  previewUri,
  isPdf,
  name,
}: {
  previewUri: string | null;
  isPdf: boolean;
  /** The document, for the viewer's title and the spoken label. */
  name: string;
}): React.ReactElement {
  const { colors } = useTheme();
  // The document's card at thumbnail size (DocumentPreview): tap it to check
  // the photo full screen, zoom and turn it.
  if (previewUri && !isPdf) {
    return <DocumentPreview source={{ uri: previewUri }} name={name} aspect={1} width={THUMB_TILE} rounded="soft" />;
  }
  if (isPdf) {
    return (
      <View
        style={{
          width: THUMB,
          height: THUMB,
          borderRadius: radius.xs,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.backgroundSecondary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="file-text" size={20} color={colors.textMuted} />
      </View>
    );
  }
  // The preview didn't survive a remount — the check still says "uploaded".
  return <Icon name="check" size={20} color={colors.success} />;
}

export function BusinessDocumentSlot({
  label,
  description = null,
  required,
  fileName,
  uploading,
  previewUri = null,
  isPdf = false,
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
  /** Open the photo/file source sheet (also serves Replace). */
  onPick: () => void;
  onRemove: () => void;
  /**
   * The slot is the FOOTER of a card that already names the document.
   *
   * So it drops everything the card above it has already said — the label
   * echo, the required star, the guidance — and its own bottom margin, and
   * the empty state reads "Upload <document>" rather than repeating the title.
   * Mirrors the Flutter slot's `compact`.
   */
  compact?: boolean;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const { code: language } = useFlowLanguage();

  if (fileName !== null && !uploading) {
    return (
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          // The chip intro's soft surface (2026-12-02): the page colour inside
          // a card (compact), the soft card colour on the page.
          borderRadius: radius.md,
          backgroundColor: compact ? colors.background : colors.surfaceSoft,
          padding: spacing.md,
          marginBottom: compact ? 0 : spacing.sm + 4,
        }}
      >
        <UploadedThumb previewUri={previewUri} isPdf={isPdf} name={label} />
        <View style={{ width: spacing.sm + 4 }} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <UiText variant="label" style={{ fontWeight: '600' }} numberOfLines={1}>
            {fileName}
          </UiText>
          {compact ? null : (
            <UiText variant="bodySmall" color={colors.textMuted}>
              {label}
            </UiText>
          )}
        </View>
        <Pressable onPress={onPick} hitSlop={8} accessibilityRole="button">
          <UiText variant="bodySmall" color={colors.primary} style={{ fontWeight: '600' }}>
            {t('business.documents.replace')}
          </UiText>
        </Pressable>
        <View style={{ width: spacing.sm + 4 }} />
        <Pressable onPress={onRemove} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('business.documents.removeSlot', { document: label })}>
          <Icon name="close" size={16} color={colors.textMuted} />
        </Pressable>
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
        <UiText variant="heading3" numberOfLines={2}>
          {compact
            ? // English reads the name mid-sentence in lower case; other languages keep its own case.
              t('business.documents.uploadSlot', { document: language === 'en' ? label.toLowerCase() : label })
            : label}
          {required && !compact ? (
            <UiText variant="heading3" color={colors.error}>
              {' *'}
            </UiText>
          ) : null}
        </UiText>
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
