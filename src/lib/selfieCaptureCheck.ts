// Reading the server's selfie check into what the person is asked to do.
// Mirrors the web SDK's `lib/selfie-capture-check.ts` word for word (and
// Flutter's `config/selfie_capture_check.dart`): see that file for why.
//
//   no_face   the comparison could not read a face: take the liveness step
//             again (Continue held back)
//   blurry    out of focus, too dark or too far: asked to take it again, with
//   dark      Continue anyway
//   small
//
// After MAX_FORCED_SELFIE_RETAKES retakes the server still flags, Continue
// anyway is always offered. A missing answer asks nothing. Pure; unit-tested.
// The words are fixed English, like the review's blurry notice beside them:
// not (yet) in the customisable text contract.

import type { SelfieCaptureCheckResponse } from '../services/api-types';

export type SelfieCaptureCheckResult = SelfieCaptureCheckResponse;
export type SelfieCaptureProblem = NonNullable<SelfieCaptureCheckResponse['problem']>;

export interface SelfieRetakeAdvice {
  problem: SelfieCaptureProblem;
  /** Whether Continue anyway is offered. */
  canContinue: boolean;
}

/** Retakes after which Continue anyway is always offered. */
export const MAX_FORCED_SELFIE_RETAKES = 2;

/** How long the check may take before the flow goes on without it. */
export const SELFIE_CHECK_TIMEOUT_MS = 8000;

const MESSAGES: Record<SelfieCaptureProblem, string> = {
  no_face: 'We could not see your face clearly enough to match it. Take the selfie again, facing the camera in good light.',
  blurry: 'Your selfie is blurry, so it may not match. Take it again, holding the phone steady until your face is sharp.',
  dark: 'Your selfie is too dark, so it may not match. Take it again somewhere brighter, with the light on your face.',
  small: 'Your face is too far from the camera, so it may not match. Take it again, holding the phone closer.',
};

/** The retake button's label while the check asks for one. */
export const SELFIE_CHECK_RETAKE = 'Take it again';
/** The line shown while the check answers. */
export const SELFIE_CHECK_CHECKING = 'Checking your selfie…';

/** PURE. What to ask, or null when the selfie is fine or nothing is known. `retakes`: the retakes the check already asked for. */
export function selfieRetakeAdvice(result: SelfieCaptureCheckResult | null, retakes: number): SelfieRetakeAdvice | null {
  if (!result?.problem) return null;
  return { problem: result.problem, canContinue: result.problem !== 'no_face' || retakes >= MAX_FORCED_SELFIE_RETAKES };
}

/** PURE. The words for a problem. */
export function selfieProblemMessage(problem: SelfieCaptureProblem): string {
  return MESSAGES[problem];
}
