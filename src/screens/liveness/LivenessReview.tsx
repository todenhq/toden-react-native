import React from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { spacing } from '../../config/theme';
import { useTheme } from '../../components/runtime';
import { useText } from '../../i18n/useText';
import { UiText } from '../../components/Typography';
import { UiButton } from '../../components/UiButton';
import { UiPulseLoader } from '../../components/UiPulseLoader';
import { Icon } from '../../components/Icon';
import { CameraBackdrop } from './Backdrop';
import { StyleAbsFill } from './constants';
import { ImmersiveFrame } from './ImmersiveFrame';
import { Panel, Pill } from './ImmersiveSurfaces';
import { ReviewScene } from './ReviewScene';
import type { SelfieUpload } from './useSelfieUpload';
import { windowOutline } from '../../lib/livenessCutout';
import type { SelfieScene } from '../../lib/selfie-review';
import { selfieProblemMessage, type SelfieRetakeAdvice } from '../../lib/selfieCaptureCheck';

// ---------------------------------------------------------------------------
// The review, full screen: the photo where the camera was, in the same
// window, so it reads as the camera held still rather than as a different
// screen.
//
// What it shows is the still the selfie was cut from, drawn as the camera drew
// it and under the same light blur and tint, moved so the face sits in the
// window and made smaller only if the face would spill over it
// (lib/selfie-review.ts, ./ReviewScene). The window keeps its shape, edged in
// green. Without that still the selfie itself fills the screen, its face on
// the window's centre. Either way one picture, the window a cutout onto it.
// The still is kept in the store beside the selfie, so a return to the
// finished step ("Selfie already taken") draws the same scene.
//
// Only with a photo to show. A restored session has the uploaded media id and
// no local file, and keeps the sheet's own review (LivenessComplete).
// ---------------------------------------------------------------------------

/** The window's green edge on the review. */
const RIM = 4;
/** Room round the window for the edge's shadow. */
const RIM_REACH = 8;

export function LivenessReview({
  selfieUri,
  scene,
  soft: reportedSoft = false,
  upload,
  done = false,
  check = { advice: null, pending: false },
  onRetake,
  onContinue,
}: {
  selfieUri: string;
  /** The still the selfie was cut from. Null when there is none. */
  scene: SelfieScene | null;
  /** The still reads out of focus. A notice, never a gate. */
  soft?: boolean;
  upload: SelfieUpload;
  /** Taken on an earlier visit: shown as finished, with Continue and no Retake. */
  done?: boolean;
  /** The server's selfie check: what it asks for (null: nothing) and whether it is still answering. */
  check?: { advice: SelfieRetakeAdvice | null; pending: boolean };
  onRetake: () => void;
  onContinue: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const soft = reportedSoft && !done;
  const { uploading, uploadError, retryInfo, selfieIdRef, videoPathRef, uploadSelfieAndVideo } = upload;
  const busy = uploading && !uploadError;

  const title = busy
    ? t('presence.review.saving')
    : done
      ? t('presence.review.doneTitle')
      : t('presence.review.captured');
  const advice = done ? null : check.advice;
  const warn = Boolean(advice) || (soft && !check.pending);
  const note = done
    ? t('presence.review.doneDescription')
    : advice
      ? selfieProblemMessage(advice.problem, t)
      : check.pending
        ? t('presence.check.checking')
        : soft
          ? t('presence.review.blurry')
          : null;
  // Continue waits for the check, and stays back when it asks for a retake that cannot be skipped.
  const continueHeld = check.pending || Boolean(advice && !advice.canContinue);

  return (
    <ImmersiveFrame
      // The picture goes where the camera went, under the same blur and tint.
      backdrop={(frame, window) => (
        <CameraBackdrop
          frame={frame}
          window={window}
          dimRoom={false}
          camera={window ? <ReviewScene scene={scene} uri={selfieUri} frame={frame} window={window} /> : null}
        />
      )}
      cutout={(window) => {
        // The window's own shape, edged in green, with a soft shadow under
        // the edge drawn in the SVG so Android shows it too.
        const edge = windowOutline(window, RIM / 2).d;
        const box = window.width + RIM_REACH * 2;
        const tall = window.height + RIM_REACH * 2;
        return (
          <>
            <View pointerEvents="none" style={{ position: 'absolute', left: -RIM_REACH, top: -RIM_REACH }}>
              <Svg
                width={box}
                height={tall}
                viewBox={`${-RIM_REACH} ${-RIM_REACH} ${box} ${tall}`}
              >
                <Path d={windowOutline(window, -1).d} fill="none" stroke="rgba(0, 0, 0, 0.16)" strokeWidth={6} />
                <Path d={edge} fill="none" stroke={colors.success} strokeWidth={RIM} />
              </Svg>
            </View>
            {busy ? (
              <View
                style={[
                  StyleAbsFill,
                  {
                    borderRadius: window.width / 2,
                    overflow: 'hidden',
                    backgroundColor: 'rgba(0,0,0,0.45)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  },
                ]}
              >
                <UiPulseLoader size={64} />
              </View>
            ) : null}
          </>
        );
      }}
      above={() => (
        <View style={{ alignItems: 'center' }}>
          <Pill>
            <Icon name="circle-check" size={18} color={colors.success} />
            <View style={{ width: 8 }} />
            <UiText variant="label" style={{ fontWeight: '600', flexShrink: 1 }}>
              {title}
            </UiText>
          </Pill>
        </View>
      )}
      footerReserve={92}
      footer={
        <Panel>
          {/* The line about the photo sits IN this panel, over the buttons,
              not in the space under the window. That space is whatever the
              window leaves, and on a shorter phone it was less than the line
              needs: the note was cut off above the buttons. One line at a
              time: a retry in progress, else the note. */}
          {retryInfo && uploading ? (
            <UiText variant="bodySmall" style={{ textAlign: 'center', marginBottom: spacing.sm }}>
              {t('presence.upload.retryingShort', { attempt: retryInfo.attempt, total: retryInfo.total })}
            </UiText>
          ) : note ? (
            <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm }}>
              {warn ? <Icon name="alert" size={16} color={colors.textDark} /> : null}
              <UiText variant="bodySmall" style={{ textAlign: warn ? 'auto' : 'center', flex: 1 }}>
                {note}
              </UiText>
            </View>
          ) : null}
          {uploadError ? (
            <UiButton
              label={t('presence.tryAgainButton')}
              disabled={uploading}
              onPress={() => void uploadSelfieAndVideo(selfieUri, videoPathRef.current)}
            />
          ) : (
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              {done ? null : (
                <View style={{ flex: 1 }}>
                  <UiButton
                    label={advice ? t('presence.check.retake') : t('common.retake')}
                    variant={advice ? 'primary' : 'outline'}
                    leadingIcon="refresh"
                    disabled={uploading}
                    onPress={onRetake}
                  />
                </View>
              )}
              <View style={{ flex: 1 }}>
                {/* Disabled and quiet while the photo uploads, never spinning:
                    the one progress mark is in the window, where the work is. */}
                <UiButton
                  label={advice ? t('common.continueAnyway') : t('common.continue')}
                  variant={advice ? 'outline' : 'primary'}
                  disabled={uploading || !selfieIdRef.current || continueHeld}
                  onPress={onContinue}
                />
              </View>
            </View>
          )}
        </Panel>
      }
    />
  );
}
