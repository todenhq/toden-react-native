import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, Pressable, View, type DimensionValue } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { radius } from '../../config/theme';
import { useTheme } from '../runtime';
import { useText } from '../../i18n';
import { UiText } from '../Typography';
import { Icon, type IconName } from '../Icon';
import { Spinner } from '../Spinner';
import { IMMERSIVE_GLASS, type HintTone } from './immersiveGlass';
import {
  BOTTOM_OFFSET,
  BOTTOM_ROW_HEIGHT,
  CAPTION_GAP,
  CAPTION_LINE_HEIGHT,
  HINT_LINE_HEIGHT,
  HINT_MAX_LINES,
  HINT_PADDING_V,
  SHUTTER_SIZE,
  SIDE_BUTTON_SIZE,
  SIDE_MARGIN,
} from '../../capture/immersiveLayout';
import { logControl } from '../../lib/click-log';

/**
 * Three equal slots across the row, so the shutter stays centred whether or
 * not the upload and torch buttons are shown.
 */
const SLOT = { flex: 1, height: SHUTTER_SIZE, alignItems: 'center', justifyContent: 'center' } as const;

/** Between upload and the torch when they share the last slot: 52 + 8 + 52 fits a third of a 375 phone. */
const SIDE_PAIR_GAP = 8;

/** Grows the 52 side buttons to a 60 target. */
const SIDE_HIT_SLOP = 4;

// Short captions under the side buttons, and the other fixed camera words:
// fixed texts (i18n/fixed/capture.ts), outside the shared customisable-texts
// contract, read through t() so they are translated.

/** The glyph on the white shutter: a deep grey, quiet but clear (well over 4.5:1 on white). */
const SHUTTER_GLYPH = 'rgba(12,14,22,0.72)';

/**
 * The icon beside an instruction, only where it adds meaning (redesign
 * 2026-12-02): a warning when the person must fix something, a tick once the
 * document is held. A plain instruction stands on its words alone.
 */
const TONE_ICON: Record<HintTone, IconName | null> = {
  neutral: null,
  action: null,
  ready: 'circle-check',
  warning: 'alert',
};

/**
 * The capture gate's live instruction, on the glass. The words always say what
 * to do, white and legible over any scene; colour is never the only signal.
 */
export function HintPill({
  hint,
  tone,
  maxWidth,
}: {
  hint: string;
  tone: HintTone;
  maxWidth: DimensionValue;
}): React.ReactElement {
  const { colors } = useTheme();
  // Amber for a warning (the words say what is wrong too); white otherwise.
  const toneColour = tone === 'warning' ? colors.warning : IMMERSIVE_GLASS.text;
  const icon = TONE_ICON[tone];

  // VoiceOver has no live regions: say a new instruction as it arrives.
  const said = useRef(hint);
  useEffect(() => {
    if (said.current === hint) return;
    said.current = hint;
    if (Platform.OS === 'ios' && hint) AccessibilityInfo.announceForAccessibility(hint);
  }, [hint]);

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={hint}
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        maxWidth,
        paddingHorizontal: 16,
        paddingVertical: HINT_PADDING_V,
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: IMMERSIVE_GLASS.border,
        backgroundColor: IMMERSIVE_GLASS.fill,
      }}
    >
      {icon ? <Icon name={icon} size={16} color={toneColour} /> : null}
      <UiText
        variant="label"
        color={IMMERSIVE_GLASS.text}
        numberOfLines={HINT_MAX_LINES}
        style={{ fontSize: 15, lineHeight: HINT_LINE_HEIGHT, fontWeight: '600', textAlign: 'center', flexShrink: 1 }}
      >
        {hint}
      </UiText>
    </View>
  );
}

/**
 * A round glass button beside the shutter, with its caption hanging below.
 * Also the captioned camera chooser's button (CameraChooser `caption`).
 */
export function SideButton({
  icon,
  caption,
  label,
  hint,
  lit,
  onPress,
}: {
  icon: IconName;
  caption: string;
  label: string;
  hint?: string;
  /** Solid white when on, so "on" never depends on the scene behind it. */
  lit?: boolean;
  onPress: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View style={{ width: SIDE_BUTTON_SIZE, height: SIDE_BUTTON_SIZE }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={lit === undefined ? undefined : { selected: lit }}
        hitSlop={SIDE_HIT_SLOP}
        style={({ pressed }) => ({
          width: SIDE_BUTTON_SIZE,
          height: SIDE_BUTTON_SIZE,
          borderRadius: radius.full,
          borderWidth: 1,
          borderColor: lit ? '#FFFFFF' : IMMERSIVE_GLASS.border,
          backgroundColor: lit
            ? pressed
              ? 'rgba(255,255,255,0.82)'
              : '#FFFFFF'
            : pressed
              ? IMMERSIVE_GLASS.pressed
              : IMMERSIVE_GLASS.fill,
          alignItems: 'center',
          justifyContent: 'center',
        })}
      >
        <Icon name={icon} size={22} color={lit ? colors.primary : IMMERSIVE_GLASS.text} />
      </Pressable>
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={{
          position: 'absolute',
          top: SIDE_BUTTON_SIZE + CAPTION_GAP,
          left: -SIDE_BUTTON_SIZE,
          right: -SIDE_BUTTON_SIZE,
          alignItems: 'center',
        }}
      >
        <UiText
          variant="bodySmall"
          color={IMMERSIVE_GLASS.caption}
          numberOfLines={1}
          style={{ fontSize: 12, lineHeight: CAPTION_LINE_HEIGHT, fontWeight: '500' }}
        >
          {caption}
        </UiText>
      </View>
    </View>
  );
}

/**
 * Upload, shutter and torch, in three equal slots along the bottom. Given a
 * `start` control (the photo camera's captioned camera chooser), that takes
 * the first slot and upload moves to the last, beside the torch, as the web
 * document camera's desktop row.
 */
export function BottomBar({
  start,
  allowUpload,
  onUpload,
  onCapture,
  busy,
  ready: cameraReady,
  progress,
  blockedHint = null,
  hasTorch,
  torch,
  onToggleTorch,
  bottomInset,
  shutterIcon = 'scan-line',
  uploadHint,
  showProgress = true,
}: {
  /** The first slot's control, in place of upload (which moves to the last slot). */
  start?: React.ReactNode;
  allowUpload: boolean;
  onUpload: () => void;
  onCapture: () => void;
  busy: boolean;
  ready: boolean;
  progress: number;
  /** Set while the four-corner gate holds capture: the shutter is disabled and says why. */
  blockedHint?: string | null;
  hasTorch: boolean;
  torch: boolean;
  onToggleTorch: () => void;
  bottomInset: number;
  /** The glyph inside the shutter: the scan's by default, a camera in photo mode. */
  shutterIcon?: IconName;
  /** The upload button's screen-reader hint, for a photo that is not of a document. */
  uploadHint?: string;
  /** The dwell round the shutter. Off where the guide draws it round the frame. */
  showProgress?: boolean;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const ready = cameraReady && !blockedHint;
  const R = 40;
  const CIRC = 2 * Math.PI * R;
  const ring = SHUTTER_SIZE + 8;

  const upload = allowUpload ? (
    <SideButton
      icon="image"
      caption={t('uploadDocument.camera.uploadCaption')}
      label={t('uploadDocument.camera.uploadInstead')}
      hint={uploadHint ?? t('uploadDocument.camera.uploadHint')}
      onPress={onUpload}
    />
  ) : null;

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: SIDE_MARGIN,
        right: SIDE_MARGIN,
        bottom: bottomInset + BOTTOM_OFFSET,
        height: BOTTOM_ROW_HEIGHT,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'flex-start',
      }}
    >
      <View style={SLOT}>{start ?? upload}</View>

      <View style={SLOT}>
        {/* The dwell, drawn around the shutter: someone holding steady can see
            it working instead of wondering whether to press. */}
        {showProgress && progress > 0 && progress < 1 ? (
          <Svg width={ring} height={ring} style={{ position: 'absolute', top: -4 }}>
            <Circle
              cx={ring / 2}
              cy={ring / 2}
              r={R}
              stroke={colors.primary}
              strokeWidth={3}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={CIRC}
              strokeDashoffset={CIRC * (1 - progress)}
              transform={`rotate(-90 ${ring / 2} ${ring / 2})`}
            />
          </Svg>
        ) : null}
        <Pressable
          // A tap on the shutter is the applicant's press; auto-capture is not (lib/click-log.ts).
          onPress={() => { logControl('capture.shutter', 'Take photo'); onCapture(); }}
          disabled={busy || !ready}
          accessibilityRole="button"
          accessibilityLabel={blockedHint ? t('uploadDocument.camera.captureBlocked', { hint: blockedHint }) : t('uploadDocument.camera.capture')}
          accessibilityState={{ disabled: busy || !ready }}
          // The camera's own shutter (redesign 2026-12-02): a white ring and a
          // disc that shrinks a little under the finger. Ready, the disc is
          // solid white; held back (corners not yet in the frame), it is
          // hollow glass, so "not yet" reads as a shape, not a grey blob, and
          // its label says why.
          style={{
            width: SHUTTER_SIZE,
            height: SHUTTER_SIZE,
            borderRadius: radius.full,
            borderWidth: 4,
            borderColor: '#FFFFFF',
            backgroundColor: 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
            opacity: busy ? 0.8 : 1,
          }}
        >
          {({ pressed }) => {
            const solid = busy || ready;
            return (
              <View
                style={{
                  width: pressed ? 58 : 64,
                  height: pressed ? 58 : 64,
                  borderRadius: radius.full,
                  backgroundColor: solid ? '#FFFFFF' : IMMERSIVE_GLASS.fill,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {busy ? (
                  <Spinner color={SHUTTER_GLYPH} />
                ) : (
                  <Icon name={shutterIcon} size={24} color={solid ? SHUTTER_GLYPH : IMMERSIVE_GLASS.caption} />
                )}
              </View>
            );
          }}
        </Pressable>
      </View>

      <View style={[SLOT, { flexDirection: 'row', gap: SIDE_PAIR_GAP }]}>
        {start ? upload : null}
        {hasTorch ? (
          <SideButton
            icon={torch ? 'zap' : 'zap-off'}
            caption={torch ? t('uploadDocument.camera.torchCaptionOn') : t('uploadDocument.camera.torchCaptionOff')}
            label={torch ? t('uploadDocument.camera.torchOff') : t('uploadDocument.camera.torchOn')}
            lit={torch}
            onPress={onToggleTorch}
          />
        ) : null}
      </View>
    </View>
  );
}
