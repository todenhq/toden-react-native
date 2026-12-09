import React from 'react';
import { View } from 'react-native';

import { spacing } from '../../config/theme';
import { useTheme } from '../../components/runtime';
import { useText } from '../../i18n/useText';
import { UiText } from '../../components/Typography';
import { UiButton } from '../../components/UiButton';
import { SelfiePreview } from './SelfiePreview';
import type { SelfieUpload } from './useSelfieUpload';
import type { LivenessFailureReason } from '../../liveness/types';
import { selfieProblemMessage, type SelfieRetakeAdvice } from '../../lib/selfieCaptureCheck';
import { defaultText } from '../../i18n/translate';
import type { TextFn } from '../../i18n/types';

// ---------------------------------------------------------------------------
// How the liveness step ends, in the sheet.
//
// COMPLETE is not "done": the selfie is uploading behind the preview, so
// Continue stays disabled until the media id exists. A failed upload keeps the
// captured selfie and offers a retry rather than sending the user back through
// the whole check for a network blip.
//
// A FAILED check is not an ending and has no screen here: it stays on the
// camera, with its reason and Try Again under the window (LivenessLive).
// ---------------------------------------------------------------------------

/** The finished step, when the person comes back to it. The same wording as
 *  the web and Flutter SDKs (English; the screens read the keys). */
export const SELFIE_DONE_TITLE = defaultText('presence.review.doneTitle');
export const SELFIE_DONE_BODY = defaultText('presence.review.doneDescription');

export function LivenessComplete({
  selfieUri,
  soft: reportedSoft = false,
  upload,
  done = false,
  check = { advice: null, pending: false },
  onRetake,
  onContinue,
}: {
  /** Taken on an earlier visit to this step: shown as finished, with Continue
   *  and no Retake, so the check runs once per session. */
  done?: boolean;
  /** Null on a restored session: the mediaId survived, the local file did not. */
  selfieUri: string | null;
  /** The still reads out of focus. A notice on the preview, never a gate. */
  soft?: boolean;
  upload: SelfieUpload;
  /** The server's selfie check: what it asks for (null: nothing) and whether it is still answering. */
  check?: { advice: SelfieRetakeAdvice | null; pending: boolean };
  onRetake: () => void;
  onContinue: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  // A finished step offers no retake, so it gives no advice to take one.
  const soft = reportedSoft && !done;
  const advice = done ? null : check.advice;
  const continueHeld = check.pending || Boolean(advice && !advice.canContinue);
  const { uploading, uploadError, retryInfo, selfieIdRef, videoPathRef, uploadSelfieAndVideo } =
    upload;
  return (
      <View>
        <SelfiePreview uri={selfieUri} uploading={uploading && !uploadError} soft={soft} />
        {done ? (
          <View style={{ marginTop: spacing.md, gap: 4 }}>
            <UiText variant="label" style={{ textAlign: 'center', fontWeight: '600' }}>
              {t('presence.review.doneTitle')}
            </UiText>
            <UiText variant="bodySmall" color={colors.textSecondary} style={{ textAlign: 'center' }}>
              {t('presence.review.doneDescription')}
            </UiText>
          </View>
        ) : null}
        {retryInfo && uploading ? (
          <UiText variant="bodySmall" color={colors.warning} style={{ textAlign: 'center', marginTop: spacing.sm }}>
            {t('presence.upload.retryingShort', { attempt: retryInfo.attempt, total: retryInfo.total })}
          </UiText>
        ) : null}
        {advice ? (
          <UiText variant="bodySmall" color={colors.warning} style={{ textAlign: 'center', marginTop: spacing.sm }} accessibilityRole="alert">
            {selfieProblemMessage(advice.problem, t)}
          </UiText>
        ) : check.pending && !done ? (
          <UiText variant="bodySmall" color={colors.textSecondary} style={{ textAlign: 'center', marginTop: spacing.sm }}>
            {t('presence.check.checking')}
          </UiText>
        ) : null}
        <View style={{ height: spacing.md }} />
        {uploadError ? (
          // The error message itself is shown as a top toast; keep a retry action.
          <UiButton
            label={t('presence.tryAgainButton')}
            // Disabled while the retry is in flight, not spinning — the progress
            // indicator belongs in the selfie frame, where the work is.
            disabled={uploading}
            onPress={() => selfieUri && void uploadSelfieAndVideo(selfieUri, videoPathRef.current)}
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
              {/* No spinner on Continue, deliberately — 1:1 with Flutter.
              
                  There is already ONE progress indicator on this screen, inside
                  the selfie frame, and it is the truthful place for it: what is
                  loading is the photo, not the button. A second spinner on the
                  action implies the tap did something, when in fact the upload
                  started the moment the selfie appeared and the button has been
                  disabled since. Disabled-and-quiet says "not yet"; a spinner
                  says "working on your request", which would be a lie. */}
              <UiButton
                label={advice ? t('common.continueAnyway') : t('common.continue')}
                variant={advice ? 'outline' : 'primary'}
                disabled={uploading || !selfieIdRef.current || continueHeld}
                onPress={onContinue}
              />
            </View>
          </View>
        )}
      </View>
  );
}

/** Why a check stopped, in the person's words. */
export function livenessFailureMessage(reason: LivenessFailureReason | null, t: TextFn = defaultText): string {
  if (reason === 'timeout') return t('presence.failed.timeoutRetry');
  if (reason === 'flash_failed') return t('presence.failed.flashUnconfirmed');
  return t('presence.failed.faceLost');
}
