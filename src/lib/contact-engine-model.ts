// ─── The engine state's shape, and the rules every event shares ──────────────
//
// The contact step's phone code engine state (design M5 section 1.2), kept
// apart from the event handlers so the send, resend and status modules can
// share the delivery, unlock and poll rules without importing each other.
// Mirrors the web SDK's lib/contact-engine-state.ts and Flutter's
// config/contact_engine_state.dart; the shared vectors pin all three.

import { deliveryFrom, type Delivery, type EngineAnswer, type EngineClock, type JsonBody } from './contact-engine-answer';
import { RESEND_COOLDOWN_CAP_MS, offsetMs } from './resend-countdown';
import { deliveryOpen } from './contact-engine-watch';

export type EngineMode = 'legacy' | 'engine';
export type Block = null | 'limit' | 'paused' | 'destination' | 'gone';

/**
 * The error the engine wants in the step's one alert. `source 'legacy'` keeps
 * today's send describer applied to `cause`, so the first-send copy is 4.5.0's;
 * `source 'engine'` is reducer-owned copy read through `t()`.
 */
export interface EngineError {
  key: string;
  source: 'engine' | 'legacy';
  serverMessage: string | null;
  cause: unknown;
  /** A send limit with a known wait: local ms until another send (the words count down to it, lib/contact-rate-limit.ts). */
  waitUntilMs?: number | null;
}

export interface EngineState {
  mode: EngineMode;
  /**
   * A code sent with no session that Core handed a bearer for (4.9.0). The bearer itself never enters the
   * state: the driver holds it in memory for this challenge and sends it on resend and status calls.
   */
  sessionless: boolean;
  challengeId: string | null;
  expiresAt: string | null;
  codeLength: number | null;
  serverChannel: string | null;
  /** Core texted this WhatsApp code by itself (its SMS fallback), as a status poll showed. */
  smsFallback: boolean;
  delivery: Delivery | null;
  offsetMs: number;
  /** Local ms past which the countdown never runs (receipt + Core's cooldown). */
  capAtMs: number | null;
  block: Block;
  retryUntilMs: number;
  inProgress: boolean;
  retryPending: boolean;
  pollStopped: boolean;
  error: EngineError | null;
  needsFreshSend: boolean;
  pendingRequestId: string | null;
  /** When Core last failed to answer the kept id (local ms); null while it is in flight. */
  pendingRequestIdAtMs: number | null;
  codeEpoch: number;
  /** 409 `send_in_progress` answers for the current code; each gets a fresh poll budget. */
  sendInProgressCount: number;
  usedUp: boolean;
  /** Since the use-up, an answer showed a newer code on its way. */
  newCodeSeen: boolean;
  /** Bumped by each resend tap and each send answer; stale polls are dropped. */
  generation: number;
}

export type PollOutput = 'start' | 'keep' | 'stop';
export type EngineEffect = 'none' | 'fallbackSend' | 'freshSend' | 'retrySameRequest' | 'endSession' | 'focusCode';

export interface EngineStep {
  state: EngineState;
  effect: EngineEffect;
  poll: PollOutput;
  /** Empty the field (and remount it: the epoch moved). */
  clearCode: boolean;
  requestId: 'clear' | 'keep' | 'none';
}

export type EngineEvent =
  | { type: 'sendAnswered'; answer: EngineAnswer }
  | { type: 'resendStarted'; requestId: string }
  | { type: 'resendAnswered'; answer: EngineAnswer; attempt: 1 | 2 }
  | { type: 'statusAnswered'; answer: EngineAnswer; generation: number }
  | { type: 'pollExhausted' }
  /** A check answered "used up"; `checkedEpoch` is the code it checked (round 4), absent = the current one. */
  | { type: 'codeUsedUp'; checkedEpoch?: number }
  /** The automatic retry waited behind a check for 15 s and gave up (round 3). */
  | { type: 'retryDropped'; atMs: number };

export interface EngineContext {
  /** A preview never runs the engine (web builder); RN passes false. */
  previewMode: boolean;
  contactChannel: 'email' | 'phone';
}

export const INITIAL_ENGINE_STATE: EngineState = {
  mode: 'legacy',
  sessionless: false,
  challengeId: null,
  expiresAt: null,
  codeLength: null,
  serverChannel: null,
  smsFallback: false,
  delivery: null,
  offsetMs: 0,
  capAtMs: null,
  block: null,
  retryUntilMs: 0,
  inProgress: false,
  retryPending: false,
  pollStopped: false,
  error: null,
  needsFreshSend: false,
  pendingRequestId: null,
  pendingRequestIdAtMs: null,
  codeEpoch: 0,
  sendInProgressCount: 0,
  usedUp: false,
  newCodeSeen: false,
  generation: 0,
};

/**
 * The poll budget a `poll: 'start'` runs under (round 3 decision 2): one per
 * code, and a fresh one for each 409 `send_in_progress`, so a resend still in
 * flight at Core is followed even after the code's own polls are spent.
 */
export const pollBudgetKey = (state: EngineState): string =>
  `${state.challengeId}#${state.codeEpoch}#${state.sendInProgressCount}`;

/** Round 4 decision 2 (M5-SEC-12): at most this many 409 budgets per code, so at most 40 polls (plus one per key after an unanswered call, lib/challenge-poller.ts). */
export const MAX_SEND_IN_PROGRESS_BUDGETS = 3;

/** Round 4 decision 1: a check made for an older code; a resent code has replaced it. */
export const isStaleCheck = (state: EngineState, checkedEpoch: number): boolean => checkedEpoch < state.codeEpoch;

export function stepOf(state: EngineState, out: Partial<Omit<EngineStep, 'state'>> = {}): EngineStep {
  return {
    state,
    effect: out.effect ?? 'none',
    poll: out.poll ?? 'keep',
    clearCode: out.clearCode ?? false,
    requestId: out.requestId ?? 'none',
  };
}

export const engineError = (key: string, serverMessage: string | null = null): EngineError => ({
  key,
  source: 'engine',
  serverMessage,
  cause: null,
});

/** The last readable `Date` sets the offset; device skew does not change between answers. */
export function learnOffset(state: EngineState, clock: EngineClock): EngineState {
  const offset = offsetMs(clock);
  return offset === null ? state : { ...state, offsetMs: offset };
}

/**
 * A new resend time and its cap. A repeat of the stored time keeps the
 * earlier cap, so a poll naming the same time never pushes the cap out.
 */
export function storeResendAt(state: EngineState, delivery: Delivery, receivedAtMs: number): EngineState {
  const at = delivery.resendAt;
  const repeat = typeof at === 'string' && at === state.delivery?.resendAt && state.capAtMs !== null;
  const capAtMs = typeof at === 'string' && !repeat ? receivedAtMs + RESEND_COOLDOWN_CAP_MS : state.capAtMs;
  return { ...state, delivery, capAtMs };
}

/** Replaces the delivery from an engine body (send, resend, 502, status). */
export function storeDelivery(state: EngineState, body: JsonBody, receivedAtMs: number): EngineState {
  const next = deliveryFrom(body);
  const sendCount = next.sendCount ?? state.delivery?.sendCount ?? null;
  const stored = storeResendAt(state, { ...next, sendCount }, receivedAtMs);
  return state.usedUp && next.status === 'pending' ? { ...stored, newCodeSeen: true } : stored;
}

/**
 * A used-up code unlocks once a code sent AFTER the use-up is promoted
 * (accepted or unknown: the states whose promotion resets Core's attempts).
 * A resend 200 names such a code by definition. `sendCount` is not used.
 */
export function unlocked(state: EngineState, resend200 = false): EngineState {
  if (!state.usedUp || !state.delivery) return state;
  const seen = resend200 || state.newCodeSeen;
  const promoted = state.delivery.status === 'accepted' || state.delivery.status === 'unknown';
  if (seen && promoted) return { ...state, usedUp: false, newCodeSeen: false };
  return { ...state, newCodeSeen: seen };
}

/**
 * Whether a poll stopped by a disposal may restart on resume: engine mode, a
 * challenge, not stopped by its budget, and a send Core is still making or a
 * delivery still pending or unknown (round 8, QA7-02).
 */
export const wantsPoll = (state: EngineState): boolean =>
  state.mode === 'engine' && state.challengeId !== null && !state.pollStopped && (state.inProgress || deliveryOpen(state));

/** Poll while the stored status may still change (lib/contact-engine-watch.ts). */
export const pollRule = (state: EngineState): 'start' | 'stop' => (deliveryOpen(state) ? 'start' : 'stop');

export const withPoll = (state: EngineState, poll: PollOutput): EngineState =>
  poll === 'start' ? { ...state, pollStopped: false } : state;
