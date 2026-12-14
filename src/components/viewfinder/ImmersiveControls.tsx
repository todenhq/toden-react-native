import React from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';

import { radius } from '../../config/theme';
import { UiText } from '../Typography';
import { Icon } from '../Icon';
import { CountryFlag } from '../CountryFlag';
import { IMMERSIVE_GLASS } from './immersiveGlass';
import { SIDE_MARGIN, TOP_BAR_GAP, TOP_BAR_HEIGHT, topBarTop } from '../../capture/immersiveLayout';
import { useText } from '../../i18n/useText';
import { CameraChooser } from './CameraChooser';
import type { CameraChoice } from './useCameraChoice';

// ---------------------------------------------------------------------------
// The full-screen camera's top bar: back at the start (the left, or the right
// in a right-to-left language), the document being captured in the middle,
// and which side of it at the end. One row, one
// height, one glass, so the guide below has nothing sitting on its edge.
// ---------------------------------------------------------------------------

/** The glass every top-bar item sits on. */
export const GLASS_SURFACE: ViewStyle = {
  height: TOP_BAR_HEIGHT,
  borderRadius: radius.full,
  borderWidth: 1,
  borderColor: IMMERSIVE_GLASS.border,
  backgroundColor: IMMERSIVE_GLASS.fill,
  flexDirection: 'row',
  alignItems: 'center',
};


export function BackButton({ onPress }: { onPress: () => void }): React.ReactElement {
  const t = useText();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('uploadDocument.camera.goBack')}
      style={({ pressed }) => ({
        ...GLASS_SURFACE,
        width: TOP_BAR_HEIGHT,
        justifyContent: 'center',
        backgroundColor: pressed ? IMMERSIVE_GLASS.pressed : IMMERSIVE_GLASS.fill,
      })}
    >
      {/* The arrow points the way back: Icon turns it round in a right-to-left language. */}
      <Icon name="back" size={20} color={IMMERSIVE_GLASS.text} />
    </Pressable>
  );
}

/**
 * Leaves the whole flow, as the sheet header's X does. Photo mode draws it
 * where the scan draws the side badge: there is no side to name.
 */
export function CloseButton({ onPress }: { onPress: () => void }): React.ReactElement {
  const t = useText();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('common.close')}
      style={({ pressed }) => ({
        ...GLASS_SURFACE,
        width: TOP_BAR_HEIGHT,
        justifyContent: 'center',
        backgroundColor: pressed ? IMMERSIVE_GLASS.pressed : IMMERSIVE_GLASS.fill,
      })}
    >
      <Icon name="close" size={20} color={IMMERSIVE_GLASS.text} />
    </Pressable>
  );
}

/** Flag + document name, so the person can see WHICH document is expected. */
export function DocumentPill({
  country,
  label,
  maxWidth,
  side,
}: {
  country: string;
  label: string;
  maxWidth: number;
  /** The side being scanned, said in the same pill ("Passport · Front"). */
  side?: 'front' | 'back';
}): React.ReactElement {
  const t = useText();
  const sideWord =
    side === 'back' ? t('uploadDocument.review.back') : side === 'front' ? t('uploadDocument.review.front') : null;
  const sideLabel =
    side === 'back'
      ? t('uploadDocument.camera.pillBack', { document: label })
      : t('uploadDocument.camera.pillFront', { document: label });
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={sideWord ? sideLabel : label}
      style={{ ...GLASS_SURFACE, paddingHorizontal: 14, gap: 8, maxWidth }}
    >
      {/* The flag carries the country on its own: a name beside it is the
          same fact twice, and it reads faster at a glance than text. */}
      {country ? <CountryFlag country={country} size={20} /> : null}
      <UiText
        variant="label"
        color={IMMERSIVE_GLASS.text}
        numberOfLines={1}
        style={{ fontSize: 15, fontWeight: '600', flexShrink: 1 }}
      >
        {label}
      </UiText>
      {sideWord ? (
        <UiText variant="label" color={IMMERSIVE_GLASS.caption} numberOfLines={1} style={{ fontSize: 15, fontWeight: '500' }}>
          {`· ${sideWord}`}
        </UiText>
      ) : null}
    </View>
  );
}

/**
 * Back, document and side on one row. In photo mode (no `side`, an `onClose`)
 * the right-hand item is the close button instead of the side badge. The
 * document pill is centred on the screen and is the item that gives way on a
 * narrow phone: it may use the width left between the two sides (the wider of
 * them, mirrored, so it stays centred), and truncates its label past that.
 */
export function TopBar({
  topInset,
  width,
  onBack,
  country,
  documentLabel,
  side,
  onClose,
  cameraChoice,
}: {
  topInset: number;
  width: number;
  onBack: (() => void) | null;
  country: string;
  documentLabel: string;
  /** The scan's side badge. Left out in photo mode. */
  side?: 'front' | 'back';
  /** Photo mode: close the whole flow. Drawn in place of the side badge. */
  onClose?: (() => void) | null;
  /** The cameras to choose between (CameraChooser), at the end of the bar.
   *  Not drawn beside photo mode's close. */
  cameraChoice?: CameraChoice | null;
}): React.ReactElement {
  // One pill says the document and its side (redesign 2026-12-02: the side
  // had a badge of its own), so both sides of the bar are one 44 button wide.
  const sideWidth = TOP_BAR_HEIGHT;
  const pillMax = Math.max(TOP_BAR_HEIGHT, width - 2 * (SIDE_MARGIN + sideWidth + TOP_BAR_GAP));
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: topBarTop(topInset),
        left: 0,
        right: 0,
        height: TOP_BAR_HEIGHT,
      }}
    >
      {onBack ? (
        <View style={{ position: 'absolute', start: SIDE_MARGIN, top: 0 }}>
          <BackButton onPress={onBack} />
        </View>
      ) : null}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' }}>
        <DocumentPill country={country} label={documentLabel} maxWidth={pillMax} side={onClose ? undefined : side} />
      </View>
      {onClose ? (
        <View style={{ position: 'absolute', end: SIDE_MARGIN, top: 0 }}>
          <CloseButton onPress={onClose} />
        </View>
      ) : cameraChoice ? (
        <View style={{ position: 'absolute', end: SIDE_MARGIN, top: 0 }}>
          <CameraChooser choice={cameraChoice} />
        </View>
      ) : null}
    </View>
  );
}
