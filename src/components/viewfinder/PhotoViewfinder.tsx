import React, { useCallback, useEffect, useRef, useState } from 'react';
import { neutralZoom } from '../../lib/camera-zoom';
import { Animated, Image, View } from 'react-native';
import { Camera, CommonResolutions, usePhotoOutput } from 'react-native-vision-camera';

import { radius } from '../../config/theme';
import { fileSizeOf } from '../../services/mediaCompress';
import { guideRect } from '../../capture/documentTurn';
import { hintTop } from '../../capture/immersiveLayout';
import { Spinner } from '../Spinner';
import { TopBar } from './ImmersiveControls';
import { BottomBar, HintPill } from './ImmersiveBottomBar';
import { IMMERSIVE_GLASS } from './immersiveGlass';
import { useCameraChoice } from './useCameraChoice';
import { CameraChooser } from './CameraChooser';
import { useTorch } from './useTorch';
import { PHOTO_SHUTTER, photoCopy, photoOverlayParts, type CapturedPhoto } from './photoMode';
import { runShutter, shutterLineKey, type ShutterLine } from './shutterRun';
import { successHaptic } from '../../services/haptics';
import { useReduceMotion } from '../StaggerIn';
import { recordCameraError } from '../../lib/step-log';
import { useText } from '../../i18n/useText';
import { useNoteCamera } from './useNoteCamera';

// A photo, not a scan: the immersive document camera's top bar and bottom row
// over a plain preview. No auto-capture, no corner, framing or text gate, no
// live instruction and no guide unless the caller asks for one. The shutter is
// always enabled and takes the full-resolution still as it is; the caller's
// own shrink-then-size-check path runs on it after.
//
// Every control the document camera has (user, 2026-12-11): back, the title
// pill and the flow's close in the top bar; Switch camera (captioned, with two
// cameras or more), the shutter, then Upload (captioned) and the torch along
// the bottom, as the web document camera's desktop row. The camera is the
// document camera's: the one picked from "Select camera" this session, else a
// back camera with a torch (useCameraChoice.ts).

export interface PhotoViewfinderProps {
  active: boolean;
  title: string;
  instruction?: string | null;
  guideAspect?: number | null;
  onPhoto: (photo: CapturedPhoto) => void;
  onBack: () => void;
  onClose: (() => void) | null;
  onUpload: (() => void) | null;
  topInset: number;
  bottomInset: number;
}

export function PhotoViewfinder(p: PhotoViewfinderProps): React.ReactElement {
  const t = useText();
  const { device, choice: cameraChoice } = useCameraChoice();
  // The document camera's name, for the photos it takes (lib/capture-cameras.ts).
  useNoteCamera('document', device);
  // Full resolution: the largest 4:3 still the camera offers, at full quality.
  // JPEG, as the system camera wrote, so the result reads as it did.
  const photoOutput = usePhotoOutput({
    targetResolution: CommonResolutions.HIGHEST_4_3,
    containerFormat: 'jpeg',
    quality: 1,
    // 'balanced', not 'quality' (2026-12-12): 'quality' fused several frames
    // after the press (and ran CameraX's maximise-quality path), so the person
    // held the document for up to a second more, for detail the step's shrink
    // to 2600 px (services/pickedPhoto) throws away.
    qualityPrioritization: 'balanced',
  });
  const { torch, cameraRef, toggleTorch } = useTorch();
  const hasTorch = device?.hasTorch ?? false;
  const ready = !!device;

  const [box, setBox] = useState({ width: 0, height: 0 });
  const overlay = photoOverlayParts({ instruction: p.instruction, guideAspect: p.guideAspect });
  const guide = overlay.guideAspect && box.height > 0 ? guideRect(box.width, box.height, overlay.guideAspect) : null;

  // The shutter is never disabled; this drops a second tap while the first
  // still is being written, so two captures never contend for the camera.
  const capturingRef = useRef(false);
  const { onPhoto } = p;
  // After the press (components/viewfinder/shutterRun.ts): the line over the
  // feed, and the photo frozen over it once its file exists.
  const [line, setLine] = useState<ShutterLine | null>(null);
  const [frozen, setFrozen] = useState<string | null>(null);
  const reduceMotion = useReduceMotion();
  const flash = useRef(new Animated.Value(0)).current;
  const dim = useRef(new Animated.Value(0)).current;
  // Opened again (a retake): the live feed, not the last photo.
  useEffect(() => {
    if (!p.active) return;
    setLine(null);
    setFrozen(null);
    dim.setValue(0);
  }, [p.active, dim]);

  const capture = useCallback(async () => {
    if (!ready || capturingRef.current) return;
    capturingRef.current = true;
    // In the press's own tick: the haptic, the flash (a plain fade with
    // reduced motion) and a dim over the feed until the photo replaces it.
    successHaptic();
    if (!reduceMotion) {
      flash.setValue(0.85);
      Animated.timing(flash, { toValue: 0, duration: 250, useNativeDriver: true }).start();
    }
    Animated.timing(dim, { toValue: 0.35, duration: reduceMotion ? 200 : 120, useNativeDriver: true }).start();
    try {
      await runShutter(
        (sensorDone) => photoOutput.capturePhotoToFile({ flashMode: 'off' }, { onDidCapturePhoto: sensorDone }),
        {
          holdStill: () => setLine('holdStill'),
          taken: () => setLine('taken'),
          photo: (photo) => {
            setFrozen(photo.uri);
            onPhoto(photo);
          },
          failed: () => {
            // A failed shutter changes nothing: the live feed, tap again.
            setLine(null);
            dim.setValue(0);
          },
        },
        { sizeOf: fileSizeOf },
      );
    } finally {
      capturingRef.current = false;
    }
  }, [ready, photoOutput, onPhoto, reduceMotion, flash, dim]);
  const shownHint = line ? t(shutterLineKey(line)) : overlay.hint;

  return (
    <View
      style={{ flex: 1, overflow: 'hidden', backgroundColor: '#000000' }}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width !== box.width || height !== box.height) setBox({ width, height });
      }}
    >
      {ready && p.active ? (
        <Camera ref={cameraRef} style={{ flex: 1 }} device={device} zoom={neutralZoom(device)} isActive={p.active} outputs={[photoOutput]} onError={recordCameraError} />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Spinner color="#FFFFFF" />
        </View>
      )}

      {/* The press: a dim over the feed, then the photo frozen over it. */}
      <Animated.View
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000000', opacity: dim }}
      />
      {frozen ? (
        <Image
          source={{ uri: frozen }}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
      ) : null}
      <Animated.View
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#FFFFFF', opacity: flash }}
      />

      {guide ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: guide.x,
            top: guide.y,
            width: guide.width,
            height: guide.height,
            borderRadius: radius.lg,
            borderWidth: 2,
            borderColor: IMMERSIVE_GLASS.caption,
          }}
        />
      ) : null}

      {box.height > 0 ? (
        <>
          <TopBar
            topInset={p.topInset}
            width={box.width}
            onBack={p.onBack}
            country=""
            documentLabel={p.title}
            onClose={p.onClose}
          />
          {shownHint ? (
            <View
              pointerEvents="none"
              style={{ position: 'absolute', top: hintTop(p.topInset), left: 0, right: 0, alignItems: 'center' }}
            >
              <HintPill hint={shownHint} tone={line === 'taken' ? 'ready' : 'neutral'} maxWidth="88%" />
            </View>
          ) : null}
          <BottomBar
            start={<CameraChooser choice={cameraChoice} caption={t('general.camera.switch')} />}
            allowUpload={!!p.onUpload}
            onUpload={() => p.onUpload?.()}
            onCapture={() => void capture()}
            busy={PHOTO_SHUTTER.busy}
            ready={PHOTO_SHUTTER.ready}
            progress={PHOTO_SHUTTER.progress}
            blockedHint={PHOTO_SHUTTER.blockedHint}
            hasTorch={hasTorch}
            torch={torch}
            onToggleTorch={() => void toggleTorch()}
            bottomInset={p.bottomInset}
            shutterIcon="camera"
            uploadHint={photoCopy(t).uploadHint}
          />
        </>
      ) : null}
    </View>
  );
}
