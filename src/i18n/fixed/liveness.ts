// ---------------------------------------------------------------------------
// Fixed texts for the selfie, liveness and its flash check, and the spoken and
// on-screen liveness guidance. Not customisable (a workflow cannot change
// them), but translated like every other text: each screen reads them through
// t(). Where the web SDK's catalogue has the same text, the key is its key.
// ---------------------------------------------------------------------------

/** Key to its English wording. */
export const LIVENESS_FIXED_TEXTS: Readonly<Record<string, string>> = {
  // The liveness machine's lines, shown and spoken (liveness/livenessState.ts,
  // useLiveness.ts, captureGuidance.ts, flashOutcome.ts). Each English text is
  // the exact text of a Toden voice clip (kyc-core docs/VOICE_GUIDANCE.md).
  'presence.position.multipleFaces': 'Make sure only your face is visible',
  'presence.position.centerFace': 'Centre your face',
  'presence.position.moveAway': 'Move further away',
  'presence.lighting.tooDark': 'Move to a brighter area',
  'presence.lighting.tooBright': 'Too bright. Reduce the glare',
  'presence.challenge.flash': 'Hold still. The screen will flash briefly',
  'presence.challenge.passed': 'Good.',
  'presence.capture.holdStill': 'Hold still…',
  'presence.capture.complete': 'Capture complete',
  'presence.flash.retry': 'Move away from bright light and hold still',
  'presence.failed.timeout': "Time's up. Please try again.",
  'presence.failed.faceLost': 'Face lost. Please try again.',
  'presence.failed.restart': 'Let’s start over. Please stay in frame.',
  // The lighting banner (screens/liveness/LightingBanner via LivenessLive).
  'presence.lighting.darkNotice':
    'It looks dark here. Move to a brighter area or near a light source for better detection.',
  'presence.lighting.brightNotice': 'Too bright. Reduce glare or move away from direct light for better detection.',
  // The instruction pill when the gesture was the wrong one (screens/liveness/resolveGuidance.ts).
  'presence.challenge.wrongGestureFollow': 'Wrong gesture. Follow the prompt',
  // The failure panel under the window (LivenessOutcome livenessFailureMessage,
  // lib/liveness-attempts.ts).
  'presence.failed.timeoutRetry': "Time's up. Let's try again.",
  'presence.failed.flashUnconfirmed': "We couldn't confirm the check. Let's try again.",
  'presence.failed.attemptsLeft.one': '{count} attempt left.',
  'presence.failed.attemptsLeft.other': '{count} attempts left.',
  'presence.tryAgainButton': 'Try Again',
  // The full-screen camera's lines (screens/liveness/ImmersiveSurfaces.tsx, LivenessWindow.tsx).
  'presence.camera.secure': 'Your selfie is sent over a secure connection',
  'presence.camera.stepCount': 'Step {step} of {total}',
  'presence.complete.announce': 'Selfie taken',
  // While the face model downloads, and when it cannot (screens/LivenessStep.tsx).
  'presence.model.preparing': 'Getting face verification ready. This only happens once.',
  'presence.model.unavailable':
    "Face verification couldn't start on this device. Check your connection and try again, or use a different device.",
  // The review (screens/liveness/LivenessReview.tsx, LivenessOutcome.tsx, SelfiePreview.tsx).
  'presence.review.saving': 'Saving your selfie…',
  'presence.review.captured': 'Selfie captured',
  'presence.review.doneTitle': 'Selfie already taken',
  'presence.review.doneDescription': 'You have completed this step. There is nothing more to do here.',
  'presence.review.restoredBadge': 'Selfie already captured',
  'presence.review.blurry':
    'This photo looks blurry. For the best chance of a match, retake it holding the phone steady until your face is sharp.',
  'presence.preview.blurryTitle': 'This photo looks blurry',
  'presence.preview.lookingGood': 'Looking good!',
  'presence.preview.blurryBody':
    'For the best chance of a match, retake it holding the phone steady until your face is sharp.',
  'presence.preview.readyBody': 'Tap Continue to submit, or Retake to try again.',
  'presence.upload.retryingShort': 'Upload failed, retrying ({attempt}/{total})',
  'presence.review.retrying': 'Upload failed. Retrying ({attempt}/{total})…',
  'presence.upload.failed': 'Your selfie could not be sent. Check your connection and try again.',
  // The server's selfie check (lib/selfieCaptureCheck.ts) and the checking screen
  // with the review off (screens/liveness/SelfieChecking.tsx).
  'presence.check.noFace':
    'We could not see your face clearly enough to match it. Take the selfie again, facing the camera in good light.',
  'presence.check.blurry':
    'Your selfie is blurry, so it may not match. Take it again, holding the phone steady until your face is sharp.',
  'presence.check.dark':
    'Your selfie is too dark, so it may not match. Take it again somewhere brighter, with the light on your face.',
  'presence.check.small':
    'Your face is too far from the camera, so it may not match. Take it again, holding the phone closer.',
  'presence.check.retake': 'Take it again',
  'presence.check.checking': 'Checking your selfie…',
  'presence.check.handoverTitle': 'Checking your selfie',
  'presence.check.handoverDescription': 'This only takes a moment.',
  // Once the check passed, with the tick: done, not still checking.
  'presence.check.passedTitle': 'Your selfie looks good',
  'presence.check.passedDescription': 'Your selfie is uploaded and checked.',
};
