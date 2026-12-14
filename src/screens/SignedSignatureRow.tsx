import React from 'react';
import { Pressable, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { Icon } from '../components/Icon';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { SignaturePreview } from '../components/SignaturePreview';
import { PreviewSkeleton } from '../components/PreviewSkeleton';
import { useRestoredPreview } from '../components/useRestoredPreview';
import { PREVIEW_TILE } from '../lib/signature';
import { signatureTileView } from '../lib/restoredMedia';
import type { SignatureDrawing } from '../lib/signature';
import { useText } from '../i18n/useText';

// A signature that has been kept: what was signed, an Edit that reopens the pad
// with it, and a remove. The same row an uploaded file gets, with the drawing
// where the file's thumbnail would be.
//
// The drawing lives only as long as the screen, so a resumed session has none:
// it shows the saved picture instead, fetched by its media id
// (lib/restoredMedia.ts), pulsing in the tile's size meanwhile, and the pen
// mark if it cannot load. MIRRORS the web card's signed row and the Flutter
// SignedSignatureRow.

export function SignedSignatureRow({
  drawing,
  mediaId = null,
  label,
  onEdit,
  onRemove,
}: {
  drawing: SignatureDrawing | null;
  /** The saved signature's id: a restored one's picture is fetched when there is no drawing. */
  mediaId?: string | null;
  label: string;
  onEdit: () => void;
  onRemove: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const tile = signatureTileView(drawing !== null, useRestoredPreview(drawing ? null : mediaId));
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        // The page colour inside the card's soft surface, as the upload slot
        // (2026-12-02).
        borderRadius: radius.md,
        backgroundColor: colors.background,
        padding: spacing.md,
      }}
    >
      {tile.kind === 'drawing' || tile.kind === 'image' ? (
        <SignaturePreview
          drawing={drawing}
          uri={tile.kind === 'image' ? tile.uri : null}
          label={t('supportingDocuments.signature.preview')}
        />
      ) : tile.kind === 'loading' ? (
        <PreviewSkeleton style={{ width: PREVIEW_TILE.width, height: PREVIEW_TILE.height, borderRadius: 8 }} />
      ) : (
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 8,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.primary50,
          }}
        >
          <Icon name="pen-line" size={16} color={colors.primary} />
        </View>
      )}
      <View style={{ width: spacing.sm + 4 }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <UiText variant="label" style={{ fontWeight: '600' }} numberOfLines={1}>
          {t('supportingDocuments.signature.saved')}
        </UiText>
      </View>
      <Pressable
        onPress={onEdit}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={t('supportingDocuments.signature.editLabel', { document: label })}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', opacity: pressed ? 0.7 : 1 })}
      >
        <Icon name="pen-line" size={14} color={colors.primary} />
        <View style={{ width: 4 }} />
        <UiText variant="bodySmall" color={colors.primary} style={{ fontWeight: '600' }}>
          {t('supportingDocuments.signature.redo')}
        </UiText>
      </Pressable>
      <View style={{ width: spacing.sm + 4 }} />
      <Pressable onPress={onRemove} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('supportingDocuments.signature.removeLabel', { document: label })}>
        <Icon name="close" size={16} color={colors.textMuted} />
      </Pressable>
    </View>
  );
}
