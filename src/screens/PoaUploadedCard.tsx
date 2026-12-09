import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { Icon, type IconName } from '../components/Icon';
import { CountryFlag } from '../components/CountryFlag';
import { DocumentPreview } from '../components/DocumentPreview';
import { useText } from '../i18n/useText';

// ---------------------------------------------------------------------------
// Proof of Address after the upload: the person's own document as a card
// (DocumentPreview: tap it to see it larger, zoom and turn it), ticked, with
// what it is, where it is from, and Replace / Remove as the card's foot (the chip intro's soft card, 2026-12-02).
// Mirrors the web SDK's steps/PoaUploadedCard.tsx. The picked file's local URI
// is kept for the thumbnail (the only way to catch "wrong photo from the
// camera roll"); after a remount it is gone and a page glyph stands in.
// ---------------------------------------------------------------------------

/** The page's own size beside its name, and its shape. */
const PAGE_WIDTH = 88;
const PAGE_HEIGHT = 114;

/** The success tick on the page's corner. */
function PageTick(): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        end: -8,
        bottom: -8,
        width: 28,
        height: 28,
        borderRadius: 14,
        borderWidth: 3,
        borderColor: colors.surfaceSoft,
        backgroundColor: colors.success,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name="check" size={14} color="#FFFFFF" strokeWidth={2.4} />
    </View>
  );
}

function UploadedPage({
  preview,
  name,
}: {
  preview: { uri: string; isPdf: boolean } | null;
  /** What the document is, for the viewer's title and the spoken label. */
  name: string;
}): React.ReactElement {
  // A photo is the document's card (DocumentPreview), opening the viewer: the
  // same card and viewer as every other document the person adds.
  if (preview && !preview.isPdf) {
    return (
      <View>
        <DocumentPreview
          source={{ uri: preview.uri }}
          name={name}
          aspect={PAGE_WIDTH / PAGE_HEIGHT}
          width={PAGE_WIDTH}
          rounded="soft"
        />
        <PageTick />
      </View>
    );
  }
  // A PDF, or a page whose photo did not survive a remount: the page glyph.
  return (
    <View
      style={{
        width: PAGE_WIDTH,
        height: PAGE_HEIGHT,
        borderRadius: radius.xs,
        backgroundColor: '#FFFFFF',
        transform: [{ rotate: '-2deg' }],
        shadowColor: '#000000',
        shadowOpacity: 0.1,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 3 },
        elevation: 3,
      }}
    >
      <View
        style={{
          flex: 1,
          borderRadius: radius.xs,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#F7F8FA',
        }}
      >
        <Icon name="file-text" size={28} color="#8A91A1" />
        {preview?.isPdf ? (
          <UiText variant="bodySmall" color="#646C7D" style={{ fontSize: 10, fontWeight: '600', marginTop: 4 }}>
            PDF
          </UiText>
        ) : null}
      </View>
      <PageTick />
    </View>
  );
}

/** One of the card's two actions: half its foot, a glyph and a word. */
function Action({
  icon,
  label,
  danger = false,
  onPress,
}: {
  icon: IconName;
  label: string;
  danger?: boolean;
  onPress: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const tint = danger ? colors.error : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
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

/** The card after a file: the document, what it is, and a way to change it. */
export function PoaUploadedCard({
  preview,
  fileName,
  typeLabel,
  country,
  onReplace,
  onRemove,
}: {
  preview: { uri: string; isPdf: boolean } | null;
  fileName: string | null;
  typeLabel: string;
  country: string | null;
  onReplace: () => void;
  onRemove: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  // Drawn as the chip intro's cards are (BackgroundAskParts; user,
  // 2026-12-02): one soft card, the document and what it is above a hairline,
  // and its two actions as the card's foot.
  return (
    <View style={{ borderRadius: radius.lg, backgroundColor: colors.surfaceSoft, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20, padding: spacing.md, paddingVertical: 20 }}>
        <UploadedPage preview={preview} name={typeLabel} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="badge-check" size={16} color={colors.success} />
            <UiText variant="bodySmall" color={colors.success} style={{ fontWeight: '600' }}>
              {t('proofOfAddress.uploaded')}
            </UiText>
          </View>
          <UiText variant="heading3" numberOfLines={2} style={{ marginTop: 6 }}>
            {fileName || typeLabel}
          </UiText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
            {country ? <CountryFlag country={country} size={16} /> : null}
            <UiText variant="bodySmall" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
              {typeLabel}
            </UiText>
          </View>
        </View>
      </View>
      <View
        style={{
          flexDirection: 'row',
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.border,
        }}
      >
        <Action icon="refresh-ccw" label={t('proofOfAddress.replace')} onPress={onReplace} />
        <View style={{ width: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />
        <Action icon="x" label={t('proofOfAddress.remove')} danger onPress={onRemove} />
      </View>
    </View>
  );
}
