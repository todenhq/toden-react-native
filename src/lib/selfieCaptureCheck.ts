// Reading the server's selfie check into what the person is asked to do.
// Mirrors the web SDK's `lib/selfie-capture-check.ts` word for word (and
// Flutter's `config/selfie_capture_check.dart`): see that file for why.
//
//   no_face   the comparison could not read a face: take the liveness step
//             again (Continue held back)
//   blurry    out of focus, too dark or too far: asked to take it again, with
//   dark      Continue anyway
//   small
//   no_colour the picture is black and white (an infrared camera): asked to
//             take it again in light, or with another camera, and Continue
//             is held back as for no_face (a colourless selfie cannot be
//             matched against a colour ID, so going on would only spend the
//             attempt)
//
// `reason` (servers from 2026-12-09) is read first, as it can say `no_colour`;
// an absent or unknown `reason` falls back to `problem`, as before.
//
// After MAX_FORCED_SELFIE_RETAKES retakes the server still flags, Continue
// anyway is always offered. A missing answer asks nothing. Pure; unit-tested.
// The words are fixed texts (i18n/fixed/liveness.ts), like the review's
// blurry notice beside them: translated, not in the customisable contract.

import type { SelfieCaptureCheckResponse } from '../services/api-types';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

export type SelfieCaptureCheckResult = SelfieCaptureCheckResponse;
/** What the check can say is wrong: a `problem` kind, or `no_colour` from `reason`. */
export type SelfieCaptureProblem = NonNullable<SelfieCaptureCheckResponse['reason']>;

export interface SelfieRetakeAdvice {
  problem: SelfieCaptureProblem;
  /** Whether Continue anyway is offered. */
  canContinue: boolean;
}

/** Retakes after which Continue anyway is always offered. */
export const MAX_FORCED_SELFIE_RETAKES = 2;

/** How long the check may take before the flow goes on without it. */
export const SELFIE_CHECK_TIMEOUT_MS = 8000;

const MESSAGE_KEYS: Record<SelfieCaptureProblem, string> = {
  no_face: 'presence.check.noFace',
  blurry: 'presence.check.blurry',
  dark: 'presence.check.dark',
  small: 'presence.check.small',
  no_colour: 'general.camera.noColour',
};

/** Reasons the comparison cannot get past: Continue waits for the retakes to run out. */
const HOLDS_CONTINUE: ReadonlySet<SelfieCaptureProblem> = new Set<SelfieCaptureProblem>(['no_face', 'no_colour']);

const isProblem = (value: unknown): value is SelfieCaptureProblem =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(MESSAGE_KEYS, value);

/**
 * PURE. What the answer says is wrong: `reason` when it is one this SDK knows,
 * else `problem` (older servers, or a reason added after this build), else
 * nothing. Anything malformed reads as nothing.
 */
export function selfieCheckProblem(result: SelfieCaptureCheckResult | null): SelfieCaptureProblem | null {
  if (!result || typeof result !== 'object') return null;
  if (isProblem(result.reason)) return result.reason;
  return isProblem(result.problem) ? result.problem : null;
}

/** PURE. Whether the selfie has colour: true, false, or null when the server did not say. */
export function selfieCheckColour(result: SelfieCaptureCheckResult | null): boolean | null {
  return typeof result?.colour === 'boolean' ? result.colour : null;
}

/** The retake button's label while the check asks for one (English; screens read `presence.check.retake`). */
export const SELFIE_CHECK_RETAKE = defaultText('presence.check.retake');
/** The line shown while the check answers (English; screens read `presence.check.checking`). */
export const SELFIE_CHECK_CHECKING = defaultText('presence.check.checking');

/**
 * PURE. What to ask, or null when the selfie is fine or nothing is known.
 * `retakes`: the retakes the check already asked for. `colourCheck`: false
 * when the platform switched the camera colour check off
 * (lib/camera-colour-switch.ts); a `no_colour` then asks nothing (Core does
 * not send it then, so this only guards a stray answer).
 */
export function selfieRetakeAdvice(
  result: SelfieCaptureCheckResult | null,
  retakes: number,
  colourCheck = true,
): SelfieRetakeAdvice | null {
  const problem = selfieCheckProblem(result);
  if (!problem) return null;
  if (problem === 'no_colour' && !colourCheck) return null;
  return { problem, canContinue: !HOLDS_CONTINUE.has(problem) || retakes >= MAX_FORCED_SELFIE_RETAKES };
}

/** PURE. The words for a problem. */
export function selfieProblemMessage(problem: SelfieCaptureProblem, t: TextFn = defaultText): string {
  return t(MESSAGE_KEYS[problem]);
}
