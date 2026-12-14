// ─── The phone code engine reducer ───────────────────────────────────────────
//
// One pure step per event (design M5 1.2): a send answer (first, fresh,
// fallback or other-channel), a resend tap and its answer, a status poll, the
// poll running out, a check saying the code is used up, and the automatic
// retry given up behind a check (`retryDropped`). A send answer with
// a `delivery` object, or (4.9.0) a sessionless send's `resendToken`, puts the
// step in engine mode for that challenge; any other answer is legacy mode,
// which renders and requests exactly as 4.5.0.
// Mirrors web lib/contact-engine-state.ts and Flutter contact_engine_state.dart.

import {
  codeLengthFrom,
  endsSession,
  isEngineAnswer,
  isEngineSendFailure,
  isObject,
  isSessionlessEngineAnswer,
  resendTokenOf,
  stringField,
  type EngineAnswer,
  type JsonBody,
} from './contact-engine-answer';
import {
  INITIAL_ENGINE_STATE,
  engineError,
  isStaleCheck,
  learnOffset,
  pollRule,
  stepOf,
  storeDelivery,
  unlocked,
  withPoll,
  type EngineContext,
  type EngineEvent,
  type EngineState,
  type EngineStep,
} from './contact-engine-model';
import { sendRefusalError } from './contact-engine-refusals';
import { resendAnswered, resendStarted } from './contact-engine-resend';
import { dropKeptRequestId } from './contact-request-id';
import { deliveryOpen } from './contact-engine-watch';
import { engineView } from './contact-engine-view';
import { replayErrorKey } from './contact-engine-links';

export { INITIAL_ENGINE_STATE as initialEngineState, isStaleCheck, pollBudgetKey } from './contact-engine-model';

/** What the hook stamps on a status request; an answer from an older one is dropped. */
export const engineGeneration = (state: EngineState): number => state.generation;

/** The same challenge again: Core replayed it inside its window; nothing new was sent. */
function replayed(state: EngineState, body: JsonBody, receivedAtMs: number): EngineStep {
  // A sessionless repeat carries no delivery: the one on screen stands.
  const stored = isEngineAnswer(body) ? storeDelivery(state, body, receivedAtMs) : state;
  const next = unlocked({ ...stored, expiresAt: stringField(body, 'expiresAt') ?? stored.expiresAt, inProgress: false });
  const key = replayErrorKey(engineView(next, { nowMs: receivedAtMs }), next.delivery?.status);
  const poll = pollRule(next);
  return stepOf({ ...withPoll(next, poll), error: engineError(key) }, { poll });
}

function adopted(state: EngineState, body: JsonBody, receivedAtMs: number): EngineStep {
  const fresh: EngineState = {
    ...state,
    mode: 'engine',
    challengeId: stringField(body, 'challengeId'),
    expiresAt: stringField(body, 'expiresAt'),
    codeLength: codeLengthFrom(body),
    serverChannel: stringField(body, 'deliveryChannel'),
    delivery: null,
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
    codeEpoch: state.codeEpoch + 1,
    sendInProgressCount: 0,
    usedUp: false,
    newCodeSeen: false,
  };
  const next = isSessionlessEngineAnswer(body)
    ? awaitingFirstRead(fresh)
    : { ...storeDelivery(fresh, body, receivedAtMs), sessionless: false };
  return stepOf(next, { poll: pollRule(next), clearCode: true });
}

/**
 * A sessionless code (4.9.0) arrives with no `delivery`: it reads as pending, and the resend control waits
 * (busy) for the first status read, which carries the bearer and names the real resend time.
 */
function awaitingFirstRead(state: EngineState): EngineState {
  return {
    ...state,
    sessionless: true,
    delivery: { status: 'pending', sendCount: null, resendAt: undefined, reason: null },
    inProgress: true,
  };
}

/** Today's answer: a new challenge, nothing engine-side. */
function legacy(state: EngineState, body: JsonBody | null): EngineStep {
  const next: EngineState = {
    ...INITIAL_ENGINE_STATE,
    offsetMs: state.offsetMs,
    generation: state.generation,
    codeEpoch: state.codeEpoch + 1,
    challengeId: stringField(body, 'challengeId'),
    expiresAt: stringField(body, 'expiresAt'),
    codeLength: isObject(body) ? codeLengthFrom(body) : null,
  };
  return stepOf(next, { poll: 'stop', clearCode: true });
}

function sendAnswered(prev: EngineState, answer: EngineAnswer, ctx: EngineContext): EngineStep {
  const state = { ...prev, generation: prev.generation + 1 };
  if (answer.kind === 'transport') return stepOf({ ...state, error: sendRefusalError(answer, ctx) });
  const body = answer.body;
  if (endsSession(body)) return stepOf(state, { effect: 'endSession' });
  const timed = learnOffset(state, answer.clock);
  const ok = answer.status >= 200 && answer.status < 300;
  const sessionless = !ctx.previewMode && ok && isSessionlessEngineAnswer(body);
  const engine = sessionless || (!ctx.previewMode && ((ok && isEngineAnswer(body)) || isEngineSendFailure(answer.status, body)));
  const received = answer.clock.receivedAtMs;
  const sameChallenge = timed.mode === 'engine' && isObject(body) && body.challengeId === timed.challengeId;
  if (engine && body) {
    // Checked before the 502 adoption, so a replayed 502 is not a fresh failed challenge.
    // A bearer means Core created the code just now: adopted afresh even under the same id (4.9.0).
    return sameChallenge && !sessionless ? replayed(timed, body, received) : adopted(timed, body, received);
  }
  // Core's repeat of a sessionless send: the same code, no bearer and no delivery. The bearer held stays.
  if (ok && body && sameChallenge && timed.sessionless && !isObject(body.delivery) && resendTokenOf(body) === null) {
    return replayed(timed, body, received);
  }
  if (ok) return legacy(timed, body);
  // A refusal keeps whatever challenge is on screen; only the alert changes.
  return stepOf({ ...timed, error: sendRefusalError(answer, ctx) });
}

/**
 * A status poll that shows Core texted a WhatsApp code by itself (its SMS
 * fallback): the poll names SMS, or one more code went out, since Core sends
 * every code after the first by SMS. Only WhatsApp to SMS: a sandbox answer
 * says `test`, never a reason to move the other way.
 */
function noteSmsFallback(state: EngineState, body: JsonBody, sentBefore: number | null): EngineState {
  if (state.serverChannel !== 'whatsapp') return state;
  const sent = state.delivery?.sendCount ?? null;
  const moreSent = sent !== null && sentBefore !== null && sent > sentBefore;
  if (stringField(body, 'deliveryChannel') !== 'sms' && !moreSent) return state;
  return { ...state, serverChannel: 'sms', smsFallback: true };
}

function statusAnswered(state: EngineState, answer: EngineAnswer, generation: number): EngineStep {
  // Requested before the last resend tap or send answer: about an older code.
  if (generation !== state.generation) return stepOf(state);
  if (answer.kind === 'transport') return stepOf({ ...state, inProgress: false });
  const body = answer.body ?? {};
  if (answer.status === 200 && body.challengeId !== state.challengeId) return stepOf(state);
  const timed = learnOffset({ ...state, inProgress: false }, answer.clock);
  // Any refusal stops polling quietly: no alert, nothing else changes.
  if (answer.status !== 200 || !isObject(body.delivery)) {
    return stepOf({ ...timed, pollStopped: true }, { poll: 'stop' });
  }
  const stored = noteSmsFallback(storeDelivery(timed, body, answer.clock.receivedAtMs), body, timed.delivery?.sendCount ?? null);
  const next = unlocked({ ...stored, expiresAt: stringField(body, 'expiresAt') ?? stored.expiresAt });
  const live = deliveryOpen(next);
  // Core has told us where this challenge stands, a lost resend included (M5-SEC-06).
  const dropped = dropKeptRequestId(next);
  return stepOf(dropped.state, { poll: body.verified === true || !live ? 'stop' : 'keep', requestId: dropped.requestId });
}

export function engineStep(state: EngineState, event: EngineEvent, ctx: EngineContext): EngineStep {
  switch (event.type) {
    case 'sendAnswered':
      return sendAnswered(state, event.answer, ctx);
    case 'resendStarted':
      return resendStarted(state, event.requestId);
    case 'resendAnswered':
      return resendAnswered(state, event.answer, event.attempt);
    case 'statusAnswered':
      return statusAnswered(state, event.answer, event.generation);
    case 'pollExhausted':
      return stepOf({ ...state, pollStopped: true, inProgress: false }, { poll: 'stop' });
    case 'codeUsedUp':
      if (state.mode !== 'engine' || state.challengeId === null) return stepOf(state);
      // About a code a resend has since replaced: Core reset the attempts (round 4, U12).
      if (event.checkedEpoch !== undefined && isStaleCheck(state, event.checkedEpoch)) return stepOf(state);
      // Core has answered a check since the id was kept (M5-SEC-06).
      return dropKeptRequestId({ ...state, usedUp: true, newCodeSeen: false });
    case 'retryDropped':
      // The id now lives 60 s from the drop; the check that held it owns the alert.
      return stepOf({ ...state, retryPending: false, pendingRequestIdAtMs: event.atMs }, { requestId: 'keep' });
    default:
      return stepOf(state);
  }
}
