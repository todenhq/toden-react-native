import {
  lightingGuidanceText,
  positionGuidanceText,
  type useLiveness,
} from '../../liveness/useLiveness';
import { placeFaceInstruction } from '../../liveness/types';
import { defaultText } from '../../i18n/translate';
import type { TextFn } from '../../i18n/types';

// ---------------------------------------------------------------------------
// Which single line the step shows, and in what tone.
//
// Ordered by severity: a warning the user must act on outranks the current
// instruction, so "move closer" is never buried under "nod your head".
// ---------------------------------------------------------------------------

export function resolveGuidance(
  l: ReturnType<typeof useLiveness>,
  t: TextFn = defaultText,
): { text: string; tone: 'normal' | 'error' } {
  if (l.multipleFaces) return { text: l.instruction, tone: 'error' };
  // Lighting is shown in its own banner (below), not as the main instruction.
  if (l.phase === 'positioning' && !l.faceDetected) {
    return { text: placeFaceInstruction(t), tone: 'normal' };
  }
  if (l.positionGuidance) return { text: positionGuidanceText(l.positionGuidance, t), tone: 'error' };
  if (l.wrongGesture) return { text: t('presence.challenge.wrongGestureFollow'), tone: 'error' };
  return { text: l.instruction, tone: 'normal' };
}

// Numbered progress steps with connectors — mirrors the web/Flutter SDKs:
// passed = solid green + checkmark, active = green-outlined number, pending =
// grey number. `active` marks the current (completed-th) step as in-progress.
