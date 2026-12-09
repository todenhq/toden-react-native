import React from 'react';
import { Pressable, View } from 'react-native';

import { radius, spacing } from '../../config/theme';
import { useTheme } from '../../components/runtime';
import { DashedBorder } from '../../components/DashedBorder';
import { Icon } from '../../components/Icon';
import { OverlayPill, pillSurface } from './EntrancePills';
import { UiText } from '../../components/Typography';
import { useText } from '../../i18n/useText';
import { Spinner } from '../../components/Spinner';
import { DocumentPreview } from '../../components/DocumentPreview';

const FRAME_HEIGHT = 300;
/** A picked entrance photo's card: a landscape photo's shape. */
const PHOTO_ASPECT = 4 / 3;

/**
 * The entrance photo: the hero of its step, so it is a full-width dropzone
 * rather than a button in a list.
 *
 * Filled, it shows the photo itself as a card (DocumentPreview, which opens
 * the viewer) with Replace and Remove over it. A RESTORED
 * session holds the uploaded mediaId but not the bytes, so that case gets an
 * honest "photo added" placeholder instead of a broken image.
 */
export function EntranceDropzone({
  uploaded,
  uploading,
  previewUri,
  required,
  onPick,
  onRemove,
}: {
  uploaded: boolean;
  uploading: boolean;
  /** Local preview of the picked file; absent on a restored session. */
  previewUri: string | null;
  required: boolean;
  onPick: () => void;
  onRemove: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();

  if (uploaded && !uploading) {
    // Web's tag: `text-[11px] font-semibold uppercase tracking-wider
    // text-primary` with a 12px check, on a 90% background.
    const badge = (
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 12,
          start: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingHorizontal: spacing.sm + 2,
          paddingVertical: 4,
          borderRadius: radius.full,
          ...pillSurface(colors.background, colors.textDark),
        }}
      >
        <Icon name="circle-check" size={12} color={colors.primary} />
        <UiText
          variant="bodySmall"
          color={colors.primary}
          style={{ fontSize: 11, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' }}
        >
          {t('address.photo.badge')}
        </UiText>
      </View>
    );
    const actions = (
      <View
        style={{
          position: 'absolute',
          end: 12,
          bottom: 12,
          flexDirection: 'row',
          gap: spacing.sm,
        }}
      >
        <OverlayPill icon="refresh-ccw" label={t('address.photo.replace')} onPress={onPick} />
        <OverlayPill icon="x" label={t('address.photo.remove')} accessibilityLabel={t('address.photo.removeLabel')} onPress={onRemove} />
      </View>
    );

    // The photo is a card like every document the person adds
    // (DocumentPreview): tap it to see it whole, zoom in on the house number,
    // turn it. Replace and Remove stay on it, above the tap.
    if (previewUri) {
      return (
        <DocumentPreview
          source={{ uri: previewUri }}
          name={t('address.photo.badge')}
          aspect={PHOTO_ASPECT}
          rounded="soft"
          overlay={
            <>
              {badge}
              {actions}
            </>
          }
        />
      );
    }

    // A restored session has the upload but not the bytes: an honest placeholder.
    return (
      <View
        style={{
          height: FRAME_HEIGHT,
          borderRadius: radius.md,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.backgroundSecondary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="check" size={30} color={colors.success} />
        <View style={{ height: spacing.sm }} />
        <UiText variant="bodyMedium" style={{ fontWeight: '600' }}>
          {t('address.photo.added')}
        </UiText>
        {badge}
        {actions}
      </View>
    );
  }

  return (
    <Pressable
      onPress={uploading ? undefined : onPick}
      disabled={uploading}
      accessibilityRole="button"
      accessibilityLabel={t('address.photo.cta')}
      style={{
        height: FRAME_HEIGHT,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: spacing.lg,
        borderRadius: radius.md,
      }}
    >
      <DashedBorder color={colors.border} radius={radius.md} strokeWidth={2} />
      {/* Web's `h-14 w-14 rounded-2xl bg-primary/10 ring-1 ring-primary/20`,
          the box Flutter draws too. */}
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: radius.md,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: `${colors.primary}1A`,
          borderWidth: 1,
          borderColor: `${colors.primary}33`,
        }}
      >
        {uploading ? (
          <Spinner size="small" color={colors.primary} />
        ) : (
          <Icon name="camera" size={24} color={colors.primary} />
        )}
      </View>
      <View style={{ height: spacing.md }} />
      <UiText variant="body" style={{ fontWeight: '600' }}>
        {uploading ? t('address.photo.uploading') : t('address.photo.cta')}
      </UiText>
      {uploading ? null : (
        <>
          <UiText
            variant="bodyMedium"
            color={colors.textSecondary}
            style={{ marginTop: spacing.xs, textAlign: 'center' }}
          >
            {required
              ? t('address.photo.hint')
              : t('address.photo.hint.optional')}
          </UiText>
          <View
            style={{
              marginTop: spacing.md,
              paddingHorizontal: spacing.sm + 2,
              paddingVertical: 4,
              borderRadius: radius.full,
              backgroundColor: colors.backgroundSecondary,
            }}
          >
            <UiText variant="bodySmall" color={colors.textSecondary} style={{ fontSize: 11, fontWeight: '500' }}>
              {t('address.photo.formats')}
            </UiText>
          </View>
        </>
      )}
    </Pressable>
  );
}
