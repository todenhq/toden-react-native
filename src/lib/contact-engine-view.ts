// ─── What the contact step shows, read off the engine state ──────────────────
//
// `engineView` is the design's view rules (M5 1.2), applied in order: the
// delivery shown, the resend control, the primary action, the field, the
// status line and the note. Pure, and read at an injected `nowMs` so the
// countdown is a function of the clock, never a counter. The fields are the
// shared vectors' `expect` object, so all three SDKs assert the same thing.

import { channelFromServer, type DeliveryStatus, type EngineChannel } from './contact-engine-answer';
import type { EngineMode, EngineState } from './contact-engine-model';
import { errorNow } from './contact-rate-limit';
import { parseIso, remainingMs, waitSeconds } from './resend-countdown';
import { keptRequestId } from './contact-request-id';

export type ResendView = 'none' | 'legacy' | 'hidden' | 'busy' | 'countdown' | 'retryWait' | 'ready';
export type PrimaryView = 'send' | 'verify' | 'sendNew' | 'resendNew';

export interface EngineView {
  mode: EngineMode;
  challengeId: string | null;
  channel: EngineChannel;
  /** Core sent this WhatsApp code again by SMS by itself: no "Text me instead", one more line. */
  smsFallback: boolean;
  /**
   * "Text me instead" may show: not after Core texted the code by itself, and in engine
   * mode only while Core still allows another code for this challenge (a switch is a resend).
   */
  textInsteadOpen: boolean;
  delivery: DeliveryStatus | null;
  /**
   * The status line: only what the person must know (a code Core texted instead, a failure,
   * one that may still arrive, an expired code). Null on the happy path (owner, 2026-12-10).
   */
  statusKey: string | null;
  /** The code's expiry (Core's clock) has passed: the line says so and Resend is open. */
  expired: boolean;
  resend: ResendView;
  resendSeconds: number | null;
  resendNoteKey: string | null;
  resendTap: 'none' | 'legacySend' | 'resend' | 'resendSameId';
  errorKey: string | null;
  /** Seconds left of a send limit's known wait: Send and the WhatsApp choice wait for it. Null without one. */
  errorWaitSeconds: number | null;
  primary: PrimaryView;
  codeField: 'none' | 'enabled' | 'disabled';
  expiresAt: string | null;
  codeLength: number | null;
}

/** Resend states that still lead somewhere (the used-up primary runs the resend tap). */
export const RESEND_CAN_HAPPEN: readonly ResendView[] = ['ready', 'countdown', 'retryWait', 'busy'];

function shownDelivery(state: EngineState): DeliveryStatus | null {
  const d = state.delivery;
  if (state.mode === 'legacy' || !d || state.block === 'gone') return null;
  // A pending left behind by a stopped poll is honestly "not confirmed".
  return d.status === 'pending' && state.pollStopped ? 'unknown' : d.status;
}

function resendOf(state: EngineState, nowMs: number): { resend: ResendView; waitMs: number } {
  if (state.challengeId === null) return { resend: 'none', waitMs: 0 };
  if (state.mode === 'legacy') return { resend: 'legacy', waitMs: 0 };
  if (state.block !== null || state.delivery?.resendAt === null) return { resend: 'hidden', waitMs: 0 };
  if (state.inProgress || state.retryPending) return { resend: 'busy', waitMs: 0 };
  const countdown = remainingMs(state.delivery?.resendAt, nowMs, state.offsetMs, state.capAtMs);
  const retry = Math.max(0, state.retryUntilMs - nowMs);
  if (Math.max(countdown, retry) === 0) return { resend: 'ready', waitMs: 0 };
  return countdown >= retry ? { resend: 'countdown', waitMs: countdown } : { resend: 'retryWait', waitMs: retry };
}

/**
 * How long until the code on screen expires, by Core's clock (the offset the
 * countdown uses), or null when no expiry applies (legacy mode, no code, a
 * code that is gone, or no `expiresAt`). The step shows no expiry timer, only
 * the resend countdown; at zero one line says the code has expired.
 */
export function msUntilExpiry(state: EngineState, nowMs: number): number | null {
  if (state.mode !== 'engine' || state.challengeId === null || state.block === 'gone') return null;
  const at = parseIso(state.expiresAt);
  return at === null ? null : at - (nowMs + state.offsetMs);
}

function primaryOf(state: EngineState, resend: ResendView, delivery: DeliveryStatus | null, expired: boolean): PrimaryView {
  if (state.challengeId === null) return 'send';
  if (state.mode === 'legacy') return 'verify';
  if (state.needsFreshSend) return 'sendNew';
  if (state.usedUp) return RESEND_CAN_HAPPEN.includes(resend) ? 'resendNew' : 'sendNew';
  // Expired with no resend left: the primary sends a new code.
  if (expired && resend === 'hidden') return 'sendNew';
  if (delivery === 'failed' && resend === 'hidden') return 'sendNew';
  return 'verify';
}

/** Core's `delivery.reason` values the SDK has its own words for; any other reads as a plain failure. */
const FAILED_REASONS: Readonly<Record<string, string>> = {
  sms_fallback_refused: 'failedFallbackRefused',
};

/**
 * The status line's words. Failed and unknown name the control on screen: no
 * resend at all, or the "Send a new code" primary (round 3, M5R2-01).
 * `unknown` never says the code failed: during Core's grace period after a
 * refused fallback, and once the SDK stops asking, the code may still arrive
 * and still verifies (and a WhatsApp code is named). Only a used-up code,
 * whose field is locked, keeps "send a new code".
 */
function statusKeyOf(
  state: EngineState,
  delivery: DeliveryStatus | null,
  resend: ResendView,
  primary: PrimaryView,
  expired: boolean,
): string | null {
  if (expired) return 'contact.delivery.expired';
  if (delivery === null) return null;
  // Nothing on the happy path; a code Core texted instead of WhatsApp is said once.
  if (delivery === 'pending' || delivery === 'accepted') return state.smsFallback ? 'contact.delivery.smsFallbackSent' : null;
  const suffix = resend === 'hidden' ? 'NoResend' : primary === 'resendNew' ? 'SendNew' : '';
  if (delivery === 'failed') {
    const base = FAILED_REASONS[state.delivery?.reason ?? ''] ?? 'failed';
    return `contact.delivery.${base}${suffix}`;
  }
  if (suffix === 'SendNew') return 'contact.delivery.unknownSendNew';
  const onWhatsapp = channelFromServer(state.serverChannel) === 'whatsapp' && !state.smsFallback;
  return `contact.delivery.unknown${onWhatsapp ? 'Whatsapp' : ''}${suffix}`;
}

export function engineView(state: EngineState, { nowMs }: { nowMs: number }): EngineView {
  const has = state.challengeId !== null;
  const delivery = shownDelivery(state);
  const untilExpiry = msUntilExpiry(state, nowMs);
  const expired = untilExpiry !== null && untilExpiry <= 0;
  const timed = resendOf(state, nowMs);
  // An expired code opens Resend at once: there is nothing left to wait for.
  const { resend, waitMs } = expired && timed.resend === 'countdown' ? { resend: 'ready' as const, waitMs: 0 } : timed;
  const primary = primaryOf(state, resend, delivery, expired);
  const codeField = !has ? 'none' : primary === 'sendNew' || primary === 'resendNew' ? 'disabled' : 'enabled';
  // Both notes say "enter the last code you received": never under a disabled field.
  const note =
    codeField !== 'enabled' || expired
      ? null
      : state.block === 'limit'
        ? 'contact.delivery.resendLimit'
        : state.block === 'paused'
          ? 'contact.delivery.resendPaused'
          : null;
  const resendTap =
    state.mode === 'legacy' && has
      ? 'legacySend'
      : resend === 'ready'
        ? keptRequestId(state, nowMs)
          ? 'resendSameId'
          : 'resend'
        : 'none';
  const shownError = errorNow(state.error, nowMs);
  return {
    mode: state.mode,
    challengeId: state.challengeId,
    channel: state.mode === 'engine' ? channelFromServer(state.serverChannel) : 'requested',
    smsFallback: state.mode === 'engine' && state.smsFallback,
    textInsteadOpen: state.mode !== 'engine' || (!state.smsFallback && resend !== 'hidden'),
    delivery,
    statusKey: statusKeyOf(state, delivery, resend, primary, expired),
    expired,
    resend,
    resendSeconds: resend === 'countdown' || resend === 'retryWait' ? waitSeconds(waitMs) : null,
    resendNoteKey: note,
    resendTap,
    errorKey: shownError.error?.key ?? null,
    errorWaitSeconds: shownError.waitSeconds,
    primary,
    codeField,
    expiresAt: state.block === 'gone' ? null : state.expiresAt,
    codeLength: state.codeLength,
  };
}
