// ─── Back onto the capture on a multi-ID flow ────────────────────────────────
//
// A multi-ID flow commits every ID on the way out of its capture, which clears
// the working capture. A step after the capture (the selfie, Proof of Address,
// supporting documents, the address section, bank account, questionnaire)
// whose previous step in the order is the capture would then land on an empty
// capture screen with no ID picked. Back reopens the last ID instead: its slot
// is uncommitted and its captures come back, as Back from the next ID's picker
// already does. Mirrors the web SDK's lib/capture-back.ts.

import { resolveIdTypeDefinition } from '../config/idTypes';
import { multiIdPlan } from '../lib/multi-id';
import { offeredIdTypeRows } from '../lib/offered-id-types';
import type { VerificationStep } from '../types/config';
import { effectiveCountry, previousStepBefore } from './derive';
import type { VerificationState } from './state';

/** The steps one ID's evidence is gathered on. */
export const ID_EVIDENCE_STEPS: ReadonlySet<VerificationStep> = new Set<VerificationStep>([
  'id-input',
  'document-capture',
  'nfc',
]);

/**
 * The evidence step Back reopens the last committed ID on, or null when Back
 * from here is an ordinary step change.
 */
export function multiIdReopenStep(state: VerificationState): VerificationStep | null {
  const slots = state.multiIdSlots;
  const last = slots[slots.length - 1];
  // An ID still being walked owns the capture screens; nothing to reopen.
  if (!last || state.selectedIdType != null) return null;
  if (!ID_EVIDENCE_STEPS.has(previousStepBefore(state.currentStep, state))) return null;
  // The order as it stood while the last ID was captured, so its own shape
  // (number screen, photo, chip read) decides the screen.
  const reopened: VerificationState = {
    ...state,
    selectedIdType: last.idType,
    chipData: last.chipData ?? null,
    multiIdSlots: slots.slice(0, -1),
  };
  const step = previousStepBefore(state.currentStep, reopened);
  if (ID_EVIDENCE_STEPS.has(step)) return step;
  return evidenceStepOf(state, last.idType);
}

/**
 * The evidence step a jump straight onto `step` reopens the last committed ID
 * on, or null when the jump is an ordinary step change.
 *
 * Go back after a refused submission jumps rather than steps: a refusal over a
 * document photo (`invalid_media` naming `documentFront` or `documentBack`)
 * aims at the capture, which on a multi-ID flow is empty by then. A refusal
 * that names the ID is handled by `goBackAfterRefusal`, which reopens THAT ID;
 * one that names none (a server from before it named the ID) lands here, and
 * the LAST ID is reopened with its captures, the same as Back onto the
 * capture, and the applicant can step Back from there into the earlier IDs.
 */
export function multiIdJumpReopenStep(state: VerificationState, step: VerificationStep): VerificationStep | null {
  const slots = state.multiIdSlots;
  const last = slots[slots.length - 1];
  if (!last || state.selectedIdType != null || !ID_EVIDENCE_STEPS.has(step)) return null;
  return evidenceStepOf(state, last.idType);
}

/** The screen an ID's evidence opens on: its number, or its photo. */
function evidenceStepOf(state: VerificationState, idType: string): VerificationStep {
  const def = resolveIdTypeDefinition(state.selectedCountry ?? state.config.country ?? '', idType);
  return def.requiresDocumentCapture === false ? 'id-input' : 'document-capture';
}

/**
 * Whether Back from this multi-ID check's own screen (its number or its
 * capture) should step into the check before it rather than onto its picker.
 * A later check left with ONE possible ID skips its picker on the way in
 * (IdTypeStep picks it), so Back onto that picker would only show a list of
 * one (2026-12-02, BVN as the second ID). Mirrors the web SDK's
 * lib/capture-back.ts backFromCheckAction.
 */
export function backSkipsSoleOptionPicker(state: VerificationState): boolean {
  if (!ID_EVIDENCE_STEPS.has(state.currentStep) || state.multiIdSlots.length === 0) return false;
  if (previousStepBefore(state.currentStep, state) !== 'id-type') return false;
  const server = state.serverConfig;
  const plan = multiIdPlan(
    { ...state.config, country: effectiveCountry(state) },
    { multiIdSlotIndex: state.multiIdSlotIndex, multiIdSlots: state.multiIdSlots },
    server.status === 'ready' ? offeredIdTypeRows(server.idTypes, state.config) : [],
  );
  return plan != null && plan.index > 0 && plan.safeOptions.length <= 1;
}
