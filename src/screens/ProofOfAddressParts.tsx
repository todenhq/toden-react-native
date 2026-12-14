import React from 'react';
import { Pressable, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { Icon, type IconName } from '../components/Icon';
import { Spinner } from '../components/Spinner';
import { useText } from '../i18n/useText';
import { tapHaptic } from '../services/haptics';

// ---------------------------------------------------------------------------
// Proof of Address: how the document comes in, as the workflow's
// `proofOfAddress.capture` says: take a photo, upload a file, or both side by
// side (the default). While the upload runs the tiles give way to one
// progress row. Split from the step (200-line rule); the step owns the
// picking, uploading and removing. Mirrors the web SDK's
// steps/PoaUploadActions.tsx (a phone has no file to drop, so no drop hint).
// ---------------------------------------------------------------------------

export type PoaCapture = 'both' | 'camera' | 'file';

/** One way in, as a tile: the camera in the brand's colour, the file on the
 *  soft surface of the chip intro's cards (BackgroundAskParts; user,
 *  2026-12-02), each with its glyph in a round tile and a title over a hint. */
function Tile({
  icon,
  title,
  hint,
  primary,
  row,
  onPress,
}: {
  icon: IconName;
  title: string;
  hint: string;
  primary: boolean;
  /** The file tile alone, the full width: laid out as a row. */
  row: boolean;
  onPress: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const fg = primary ? colors.onPrimary : colors.textDark;
  return (
    <Pressable
      onPress={() => {
        tapHaptic();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={t('proofOfAddress.action.label', { title, hint })}
      style={({ pressed }) => ({
        flex: 1,
        flexDirection: row ? 'row' : 'column',
        alignItems: row ? 'center' : 'flex-start',
        justifyContent: row ? 'flex-start' : 'space-between',
        gap: spacing.md,
        minHeight: row ? 0 : 132,
        padding: spacing.md,
        borderRadius: radius.lg,
        backgroundColor: primary ? colors.primary : colors.surfaceSoft,
        opacity: pressed ? 0.9 : 1,
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: radius.full,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: primary ? 'rgba(255,255,255,0.22)' : `${colors.primary}24`,
        }}
      >
        <Icon name={icon} size={20} color={primary ? colors.onPrimary : colors.primary} />
      </View>
      <View style={{ flexShrink: 1 }}>
        <UiText variant="heading3" color={fg}>
          {title}
        </UiText>
        <UiText
          variant="bodySmall"
          color={primary ? colors.onPrimary : colors.textSecondary}
          style={[{ marginTop: 2 }, primary ? { opacity: 0.8 } : null]}
        >
          {hint}
        </UiText>
      </View>
    </Pressable>
  );
}

export function PoaUploadActions({
  capture = 'both',
  uploading,
  fileHint,
  onCamera,
  onFile,
  uploadingLabel,
}: {
  capture?: PoaCapture;
  uploading: boolean;
  /** Under "Upload a file": what can be chosen in this build. */
  fileHint: string;
  /** The progress row's words; proof of address's own by default. */
  uploadingLabel?: string;
  onCamera: () => void;
  onFile: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();

  if (uploading) {
    return (
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={uploadingLabel ?? t('proofOfAddress.uploading')}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          padding: spacing.md,
          borderRadius: radius.lg,
          backgroundColor: colors.surfaceSoft,
        }}
      >
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: `${colors.primary}24`,
          }}
        >
          <Spinner size={16} color={colors.primary} />
        </View>
        <UiText variant="label">{uploadingLabel ?? t('proofOfAddress.uploading')}</UiText>
      </View>
    );
  }

  // Two tiles side by side (user, 2026-12-02, after a card of rows): taking
  // a photo is the way most people will go, so it is the filled one.
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm + 4 }}>
      {capture !== 'file' ? (
        <Tile
          icon="camera"
          title={t('proofOfAddress.action.camera')}
          hint={t('proofOfAddress.action.cameraHint')}
          primary
          row={false}
          onPress={onCamera}
        />
      ) : null}
      {capture !== 'camera' ? (
        <Tile
          icon="upload"
          title={t('proofOfAddress.action.file')}
          hint={fileHint}
          primary={false}
          row={capture === 'file'}
          onPress={onFile}
        />
      ) : null}
    </View>
  );
}
