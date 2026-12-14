import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useTheme } from '../runtime';
import { Icon } from '../Icon';
import { FloatingSheet } from '../glass/FloatingSheet';
import { SheetBody, SheetCard, SheetIntro, SheetRow } from '../SheetParts';
import { spacing } from '../../config/theme';
import { IMMERSIVE_GLASS } from './immersiveGlass';
import { SideButton } from './ImmersiveBottomBar';
import { TOP_BAR_HEIGHT } from '../../capture/immersiveLayout';
import { useText } from '../../i18n/useText';
import { offersCameraChoice } from '../../lib/camera-choice';
import type { CameraChoice } from './useCameraChoice';

// ---------------------------------------------------------------------------
// "Select camera": a round glass button at the end of the document camera's
// top bar (captioned at the start of the photo camera's bottom row) that opens a sheet listing the phone's cameras in words (back, back
// ultra wide, back telephoto, front, ...). The camera in use is ticked and
// says so. Shown only when there are two or more cameras. Mirrors the web
// SDK's components/viewfinder/CameraChooser.tsx and Flutter's
// widgets/camera_chooser.dart.
// ---------------------------------------------------------------------------

export function CameraChooser({
  choice,
  caption,
}: {
  choice: CameraChoice | null | undefined;
  /** A word under the button: the bottom row's captioned side button
   *  (the photo camera, PhotoViewfinder), in place of the top bar's. */
  caption?: string;
}): React.ReactElement | null {
  const t = useText();
  const [open, setOpen] = useState(false);
  if (!choice || !offersCameraChoice(choice.options)) return null;
  if (caption) {
    return (
      <>
        <SideButton
          icon="switch-camera"
          caption={caption}
          label={t('general.camera.switch')}
          onPress={() => setOpen(true)}
        />
        <CameraSheet open={open} choice={choice} onClose={() => setOpen(false)} />
      </>
    );
  }
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t('general.camera.switch')}
        style={({ pressed }) => ({
          height: TOP_BAR_HEIGHT,
          width: TOP_BAR_HEIGHT,
          borderRadius: TOP_BAR_HEIGHT / 2,
          borderWidth: 1,
          borderColor: IMMERSIVE_GLASS.border,
          backgroundColor: pressed ? IMMERSIVE_GLASS.pressed : IMMERSIVE_GLASS.fill,
          alignItems: 'center',
          justifyContent: 'center',
        })}
      >
        <Icon name="switch-camera" size={20} color={IMMERSIVE_GLASS.text} />
      </Pressable>
      <CameraSheet open={open} choice={choice} onClose={() => setOpen(false)} />
    </>
  );
}

function CameraSheet({
  open,
  choice,
  onClose,
}: {
  open: boolean;
  choice: CameraChoice;
  onClose: () => void;
}): React.ReactElement {
  const t = useText();
  const { colors } = useTheme();
  const title = t('general.camera.select');
  return (
    <FloatingSheet visible={open} onClose={onClose}>
      <SheetBody>
        {/* Opens as the other sheets do: the switch glyph in its two soft
            rings over the title (user, 2026-12-11; web's CameraSheetHeader). */}
        <View style={{ marginBottom: spacing.lg }}>
          <SheetIntro icon="switch-camera" title={title} />
        </View>
        <SheetCard accessibilityRole="radiogroup" accessibilityLabel={title}>
          {choice.options.map((option, i) => {
            const inUse = option.id === choice.currentId;
            return (
              <SheetRow
                key={option.id}
                first={i === 0}
                icon="camera"
                title={option.label}
                caption={inUse ? t('general.camera.inUse') : null}
                selected={inUse}
                accessibilityRole="radio"
                trailing={inUse ? <Icon name="check" size={20} color={colors.primary} /> : null}
                onPress={() => {
                  onClose();
                  if (!inUse) choice.onChoose(option.id);
                }}
              />
            );
          })}
        </SheetCard>
      </SheetBody>
    </FloatingSheet>
  );
}
