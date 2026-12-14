import React from 'react';
import { View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme } from './runtime';
import { UiText } from './Typography';
import { UiButton } from './UiButton';
import { Icon } from './Icon';
import { Spinner } from './Spinner';
import { UploadedDocumentPage } from './UploadedDocumentPage';
import { useText } from '../i18n/useText';
import { PHOTO_SAVE_COPY, type PendingPhoto } from '../lib/photoSave';

// ---------------------------------------------------------------------------
// A photo just taken with the SDK's camera, shown at once while it is saved
// behind it (lib/photoSave.ts). The page is the photo itself, drawn from its
// own file, without the uploaded tick until the save lands. While saving it
// says so and that the document can be put down; a failed save keeps the
// photo here with Try again (the same photo) and Retake (the camera). The
// reason is the step's own upload error, shown where the step shows it.
// ---------------------------------------------------------------------------

export function PendingPhotoCard({
  pending,
  label,
  onRetry,
  onRetake,
  surface,
}: {
  pending: PendingPhoto;
  /** What the document is, for the viewer's title and the spoken label. */
  label: string;
  onRetry: () => void;
  onRetake: () => void;
  /** The colour behind the card (the page colour inside a soft card). */
  surface?: string;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const background = surface ?? colors.surfaceSoft;
  const saving = pending.status === 'saving';
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ borderRadius: radius.md, backgroundColor: background, padding: spacing.md, gap: spacing.md }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
        <UploadedDocumentPage
          preview={{ uri: pending.uri, isPdf: false }}
          name={label}
          ringColor={background}
          ticked={false}
        />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {saving ? (
              <Spinner size="small" color={colors.primary} />
            ) : (
              <Icon name="circle-x" size={16} color={colors.error} />
            )}
            <UiText variant="label" style={{ fontWeight: '600', flexShrink: 1 }} numberOfLines={2}>
              {saving ? t(PHOTO_SAVE_COPY.saving) : label}
            </UiText>
          </View>
          {saving ? (
            <UiText variant="bodySmall" color={colors.textSecondary}>
              {t(PHOTO_SAVE_COPY.taken)}
            </UiText>
          ) : null}
        </View>
      </View>
      {saving ? null : (
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <UiButton label={t(PHOTO_SAVE_COPY.retake)} variant="outline" fullWidth={false} style={{ flex: 1 }} onPress={onRetake} />
          <UiButton label={t(PHOTO_SAVE_COPY.retry)} fullWidth={false} style={{ flex: 1 }} onPress={onRetry} />
        </View>
      )}
    </View>
  );
}

/** The step's Continue while a photo is saved: disabled, busy, "Saving…". */
export function SavingContinue(): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  return (
    <UiButton
      label={t(PHOTO_SAVE_COPY.saving)}
      disabled
      leading={<Spinner size="small" color={`${colors.onPrimary}80`} />}
    />
  );
}
