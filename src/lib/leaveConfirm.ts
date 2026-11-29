import type { VerificationStep } from '../types/config';

// ---------------------------------------------------------------------------
// "Leave verification?" before the flow closes mid-verification
// (components/LeaveConfirmSheet.tsx). Every way of closing asks first: the
// sheet header's X, a full-screen screen's own X (the photo camera, the
// liveness camera), the iOS swipe down on the flow's sheet and Android's back
// on the flow's first step. The same rules as the web SDK's
// lib/leave-confirm.ts and the Flutter SDK's config/leave_confirm.dart.
// ---------------------------------------------------------------------------

/**
 * Whether closing asks first. Not when there is nothing to lose or nothing
 * left to do: the consent screen (the opening one, before anything is
 * entered), the submitted screen and its outcomes, a screen that ends the flow
 * (the config error, a cancelled, declined or refused session), and never with
 * `disableClose`, where nothing can close the flow in the first place.
 */
export function asksBeforeLeaving({
  step,
  ended,
  disableClose,
}: {
  step: VerificationStep;
  /** A screen that ends the flow is up (config error, cancelled, declined, refused). */
  ended: boolean;
  disableClose?: boolean;
}): boolean {
  if (disableClose === true || ended) return false;
  return step !== 'consent' && step !== 'submitted';
}

/** What a request to close does: ask first, close at once, or nothing. */
export type CloseRequest = 'ask' | 'leave' | 'ignore';

export function closeRequest({
  closable,
  asks,
  asking,
}: {
  /** Closing is offered at all (not `disableClose`). */
  closable: boolean;
  /** asksBeforeLeaving for the screen on show. */
  asks: boolean;
  /** The question is already up: a second X changes nothing. */
  asking: boolean;
}): CloseRequest {
  if (!closable || asking) return 'ignore';
  return asks ? 'ask' : 'leave';
}

/**
 * Whether the person can come back to finish: the attempt session saves their
 * progress as they go and resumes it for the same user or device
 * (store/session.ts). No session (a start that failed), nothing to come back to.
 */
export function progressResumable(sessionId: string | null | undefined): boolean {
  return typeof sessionId === 'string' && sessionId.length > 0;
}

/** The sheet's line on what happens to their progress. */
export function leaveDescriptionKey(resumable: boolean): string {
  return resumable ? 'general.leave.description' : 'general.leave.description.unsaved';
}

/** Leave closes the flow once, however quickly it is pressed again. */
export function leaveOnce(leave: () => void): () => void {
  let left = false;
  return () => {
    if (left) return;
    left = true;
    leave();
  };
}

// ---------------------------------------------------------------------------
// The flow Modal's onRequestClose. Android's back walks the flow back a step
// and reaches the question only from the first step; on iOS it is the swipe
// down on the flow's sheet (the modal refuses the swipe and reports it), which
// means "close", so it goes where the X goes.
// ---------------------------------------------------------------------------

/**
 * Result of a back request handled inside the flow:
 *   'navigated' — went back a step; the caller should NOT close.
 *   'blocked'   — the flow kept it: close is disabled, Back is not offered, or
 *                 "Leave verification?" is now up; swallow it.
 *   'close'     — nothing to ask and close allowed; the caller should close.
 */
export type BackResult = 'navigated' | 'blocked' | 'close';

/** Why the Modal asked to close: Android's back, or iOS's swipe down. */
export type CloseReason = 'back' | 'dismiss';

export function closeReasonFor(platform: string): CloseReason {
  return platform === 'ios' ? 'dismiss' : 'back';
}

/**
 * Builds the `<Modal onRequestClose>` handler. It first asks the flow's
 * handler (via `backRef`); only a 'close' with close allowed actually closes.
 * Falls back to `close()` if the flow has not wired a handler yet (before
 * first paint).
 */
export function makeRequestClose(
  backRef: { current: ((reason: CloseReason) => BackResult) | null },
  close: () => void,
  blockDismiss: boolean,
  reason: CloseReason,
): () => void {
  return () => {
    const result = backRef.current?.(reason);
    if (result === 'navigated' || result === 'blocked') return;
    if (!blockDismiss) close();
  };
}
