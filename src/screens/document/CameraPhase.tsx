import React from 'react';
import { Modal, Pressable, View } from 'react-native';

import { spacing } from '../../config/theme';
import { useTheme } from '../../components/runtime';
import { UiText } from '../../components/Typography';
import { Icon } from '../../components/Icon';
import { CameraViewfinder } from '../../components/CameraViewfinder';
import { useText } from '../../i18n/useText';
import { FlowDirection } from '../../i18n/FlowLanguageRoot';
import type { MrzScan } from '../../mrz/parse';
import type { CornerFraming } from '../../capture/useCornerGate';
import type { GuideRect } from '../../capture/documentTurn';

/** The upright-frame details a capture carries (CameraViewfinder's `turn`). */
export type CaptureTurn = { guide: GuideRect; readTurn: number | null };

export interface CameraPhaseProps {
  isBack: boolean;
  /** The document has a back to scan: only then does the camera name the side. */
  twoSided?: boolean;
  /** True once the live preview is actually on screen — drives immersive mode. */
  cameraLive: boolean;
  active: boolean;
  documentLabel: string;
  guideAspect: number;
  busy: boolean;
  allowUpload: boolean;
  /** Record sound on the side's video. */
  recordAudio?: boolean;
  country: string;
  idType?: string;
  mrzAlreadyCaptured: boolean;
  onMrz: (scan: MrzScan) => void;
  onCapture: (uri: string, videoPath: string | null, viewAr: number, framing: CornerFraming | null, turn: CaptureTurn | null) => void;
  onUpload: () => void;
  onBack: () => void;
  /** Safe-area bottom inset for the full-bleed camera's controls. */
  bottomInset?: number;
  /** The back follows the front with no tap: tell them to turn it over first. */
  turnOver?: boolean;
  /**
   * A screen that must open over the camera (the crop screen for an uploaded
   * photo). Rendered INSIDE the full-screen camera modal: iOS cannot open a
   * second screen from the one underneath while it is still showing the
   * camera, and says nothing when it refuses.
   */
  overlay?: React.ReactNode;
}

/**
 * The document-capture camera, in both of its shapes.
 *
 * IMMERSIVE is the normal one: the camera owns the screen, because the sheet's
 * header, padding and scroll view are exactly what force a small viewfinder on
 * a short phone — and a camera you have to scroll to is a broken camera. The
 * pill and helper text go with it; the viewfinder carries that information as
 * live overlays instead.
 *
 * The framed shape below it is what renders in the brief window while the OS
 * permission prompt is open, where there is no live preview to hand the screen
 * to yet.
 */
export function CameraPhase(p: CameraPhaseProps): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();

  const viewfinder = (extra: {
    fill?: boolean;
    onBack?: () => void;
    onUpload?: (() => void) | null;
    bottomInset?: number;
  }) => (
    <CameraViewfinder
      active={p.active}
      side={p.isBack ? 'back' : 'front'}
      twoSided={p.twoSided}
      documentLabel={p.documentLabel}
      guideAspect={p.guideAspect}
      onCapture={p.onCapture}
      busy={p.busy}
      recordAudio={p.recordAudio}
      // Auto-capture needs to know WHICH document it is looking for — without
      // this it would fire on any text-dense frame.
      country={p.country}
      idType={p.idType}
      // Banking the MRZ from a live frame is what spares the user scanning the
      // same passport again at the chip step. Only the front carries one.
      onMrz={p.isBack ? undefined : p.onMrz}
      mrzAlreadyCaptured={p.mrzAlreadyCaptured}
      turnOver={p.turnOver}
      {...extra}
    />
  );

  if (p.cameraLive) {
    // A FULL-SCREEN modal of its own, not just full-bleed content.
    //
    // The SDK's sheet is an iOS pageSheet: inset from the top, rounded, with
    // the card visible behind it. Filling that still leaves the camera in a
    // letterboxed card — and a document held at arm's length needs every pixel.
    //
    // Presenting it as a Modal rather than switching the sheet's own
    // presentationStyle matters: a Modal's children stay in the SAME React
    // tree, so this step keeps its state (the acknowledged primer, the captured
    // front) — where changing presentationStyle on a live modal remounts the
    // subtree and loses it. It closes when the capture finishes, and the sheet
    // is exactly as it was.
    return (
      <Modal
        visible
        animationType="fade"
        presentationStyle="fullScreen"
        statusBarTranslucent
        onRequestClose={p.onBack}
      >
        {/* Its own window, so its own root in the flow's writing direction. */}
        <FlowDirection style={{ backgroundColor: '#000000' }}>
          {viewfinder({
            fill: true,
            onBack: p.onBack,
            // The gallery escape stays reachable full-screen: it is the
            // fallback when the camera will not read a worn or laminated
            // document.
            onUpload: p.allowUpload ? p.onUpload : null,
            bottomInset: p.bottomInset ?? 0,
          })}
          {p.overlay}
        </FlowDirection>
      </Modal>
    );
  }

  return (
    <View>
      {p.overlay}
      {/* The back's reminder to turn the card over. Nothing sits above it:
          the sheet's heading already names the document and the side. */}
      {p.isBack ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.xs + spacing.md }}>
          <Icon name="credit-card" size={14} color={colors.primary} />
          <View style={{ width: 4 }} />
          <UiText variant="bodySmall" color={colors.primary} style={{ fontWeight: '500' }}>
            {t('uploadDocument.flipBanner')}
          </UiText>
        </View>
      ) : null}
      {viewfinder({})}
      {!p.busy ? (
        <>
          <View style={{ height: spacing.md }} />
          <UiText variant="bodySmall" style={{ textAlign: 'center' }}>
            {t('uploadDocument.camera.manualCapture')}
          </UiText>
          {p.allowUpload ? (
            <Pressable
              onPress={p.onUpload}
              accessibilityRole="button"
              accessibilityLabel={t('uploadDocument.camera.uploadInstead')}
              accessibilityHint={t('uploadDocument.camera.uploadHint')}
              hitSlop={8}
              style={{ marginTop: spacing.xs, minHeight: 44, justifyContent: 'center' }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                <UiText variant="bodyMedium">{`${t('uploadDocument.camera.havingTrouble')} `}</UiText>
                <Icon name="upload" size={16} color={colors.primary} />
                <View style={{ width: 4 }} />
                <UiText variant="bodyMedium" color={colors.primary} style={{ fontWeight: '700' }}>
                  {t('uploadDocument.camera.uploadInstead')}
                </UiText>
              </View>
            </Pressable>
          ) : null}
        </>
      ) : null}
    </View>
  );
}
