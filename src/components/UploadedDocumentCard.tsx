import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme } from './runtime';
import { UiText } from './Typography';
import { Icon, type IconName } from './Icon';
import { UploadedDocumentPage } from './UploadedDocumentPage';
import { useText } from '../i18n/useText';

// ---------------------------------------------------------------------------
// An uploaded document, as proof of address shows it: the small ticked page
// (UploadedDocumentPage: tap a photo to see it larger; a restored upload's
// picture is fetched by its media id), "Document uploaded", the file's name
// and a line saying what it is, then Replace and Remove as the card's foot.
// One card for proof of address, the supporting documents and the company
// documents (user, 2026-12-12: "the preview should look like the preview from
// POA"), so the three cannot drift; each step keeps its own words under the
// name and its own actions. The web SDK's components/UploadedDocumentCard and
// Flutter's widgets/uploaded_document_card.dart are the same card.
// ---------------------------------------------------------------------------

/** One of the card's two actions: half its foot, a glyph and a word. */
function Action({
  icon,
  label,
  accessibilityLabel,
  danger = false,
  onPress,
}: {
  icon: IconName;
  label: string;
  accessibilityLabel?: string;
  danger?: boolean;
  onPress: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const tint = danger ? colors.error : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => ({
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        minHeight: 52,
        backgroundColor: pressed ? (danger ? colors.errorBg : `${colors.primary}14`) : 'transparent',
      })}
    >
      <Icon name={icon} size={16} color={tint} />
      <UiText variant="bodyMedium" color={tint} style={{ fontWeight: '600' }}>
        {label}
      </UiText>
    </Pressable>
  );
}

export function UploadedDocumentCard({
  preview,
  mediaId = null,
  fileName,
  label,
  detail = null,
  replaceLabel,
  removeLabel,
  onReplace,
  onRemove,
  surface,
  ticked = true,
}: {
  /** The picked file's local URI and kind; null once a remount lost it. */
  preview: { uri: string; isPdf: boolean } | null;
  /** The upload's id, so a restored one shows its picture from the server. */
  mediaId?: string | null;
  /** The file's name; the document's label when there is none. */
  fileName: string | null;
  /** What the document is: the viewer's title, and the name when there is no file name. */
  label: string;
  /** The line under the name: what it is, in the step's own words. */
  detail?: React.ReactNode;
  /** Spoken names for Replace and Remove, naming the document. */
  replaceLabel?: string;
  removeLabel?: string;
  onReplace: () => void;
  onRemove: () => void;
  /** The card's colour, where it sits on the soft surface already. */
  surface?: string;
  /** The page's tick; off while a photo is still being saved. */
  ticked?: boolean;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const background = surface ?? colors.surfaceSoft;
  return (
    <View style={{ borderRadius: radius.lg, backgroundColor: background, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20, padding: spacing.md, paddingVertical: 20 }}>
        <UploadedDocumentPage preview={preview} mediaId={mediaId} name={label} ringColor={background} ticked={ticked} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="badge-check" size={16} color={colors.success} />
            <UiText variant="bodySmall" color={colors.success} style={{ fontWeight: '600' }}>
              {t('proofOfAddress.uploaded')}
            </UiText>
          </View>
          <UiText variant="heading3" numberOfLines={2} style={{ marginTop: 6 }}>
            {fileName || label}
          </UiText>
          {detail ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>{detail}</View>
          ) : null}
        </View>
      </View>
      <View
        style={{
          flexDirection: 'row',
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.border,
        }}
      >
        <Action icon="refresh-ccw" label={t('proofOfAddress.replace')} accessibilityLabel={replaceLabel} onPress={onReplace} />
        <View style={{ width: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />
        <Action icon="x" label={t('proofOfAddress.remove')} accessibilityLabel={removeLabel} danger onPress={onRemove} />
      </View>
    </View>
  );
}
