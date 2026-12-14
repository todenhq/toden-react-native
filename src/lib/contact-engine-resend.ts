// ─── A resend tap and its answer ─────────────────────────────────────────────
//
// `POST /contact/resend` in engine mode. Two things decide what an answer
// means. First, whether Core answered at all: a transport failure, or a 5xx
// whose body names no error (a gateway's page, not Core), is "no answer", and
// the same clientRequestId is retried once after 1 s so Core can replay what
// really happened rather than send twice. Any answer from Core ends that id.
// Second, the refusal table (contact-engine-refusals.ts). Design M5 1.2.

import { errorCodeOf, isEngineAnswer, codeLengthFrom, endsSession, stringField, isObject, type EngineAnswer, type JsonBody } from './contact-engine-answer';
import {
  MAX_SEND_IN_PROGRESS_BUDGETS,
  engineError,
  learnOffset,
  pollRule,
  stepOf,
  storeDelivery,
  storeResendAt,
  unlocked,
  withPoll,
  type EngineState,
  type EngineStep,
  type PollOutput,
} from './contact-engine-model';
import { resendRefusalRule, type RefusalRule } from './contact-engine-refusals';
import { engineView } from './contact-engine-view';
import { CATCH_ALL_WAIT_MS, RATE_LIMITED_WAIT_MS, parseIso, retryAfterSeconds } from './resend-countdown';

export function resendStarted(state: EngineState, requestId: string): EngineStep {
  return stepOf({ ...state, pendingRequestId: requestId, pendingRequestIdAtMs: null, error: null, generation: state.generation + 1 });
}

/** No answer from Core: nothing came back, or a gateway's 5xx page. */
export function noCoreAnswer(answer: EngineAnswer): 'transport' | 'gateway' | null {
  if (answer.kind === 'transport') return 'transport';
  return answer.status >= 500 && errorCodeOf(answer.body) === null ? 'gateway' : null;
}

function unanswered(state: EngineState, lost: 'transport' | 'gateway', attempt: 1 | 2, receivedAtMs: number): EngineStep {
  if (attempt === 1) {
    return stepOf({ ...state, retryPending: true }, { effect: 'retrySameRequest', requestId: 'keep' });
  }
  // Kept for the next tap, but only for a while (lib/contact-request-id.ts, M5-SEC-06).
  const base = { ...state, retryPending: false, inProgress: false, pendingRequestIdAtMs: receivedAtMs };
  const next =
    lost === 'transport'
      ? { ...base, error: engineError('contact.error.network') }
      : { ...base, error: engineError('contact.error.generic'), retryUntilMs: receivedAtMs + CATCH_ALL_WAIT_MS };
  return stepOf(next, { requestId: 'keep' });
}

function resent(state: EngineState, body: JsonBody, receivedAtMs: number): EngineStep {
  const stored = storeDelivery(state, body, receivedAtMs);
  const updated: EngineState = {
    ...stored,
    expiresAt: stringField(body, 'expiresAt') ?? stored.expiresAt,
    codeLength: codeLengthFrom(body) ?? stored.codeLength,
    serverChannel: stringField(body, 'deliveryChannel') ?? stored.serverChannel,
    block: null,
    retryUntilMs: 0,
    error: null,
    codeEpoch: stored.codeEpoch + 1,
    sendInProgressCount: 0,
  };
  const next = unlocked(updated, true);
  const poll = pollRule(next);
  // Focus follows a new code only into a field that takes typing.
  const focus = engineView(next, { nowMs: receivedAtMs }).codeField === 'enabled' ? 'focusCode' : 'none';
  return stepOf(withPoll(next, poll), { effect: focus, poll, clearCode: true, requestId: 'clear' });
}

function waitMs(rule: RefusalRule, answer: EngineAnswer): number {
  const wait = rule.wait;
  if (wait === 'rateLimited') return rule.waitSeconds ? rule.waitSeconds * 1000 : RATE_LIMITED_WAIT_MS;
  if (wait === 'catchAll') return CATCH_ALL_WAIT_MS;
  return retryAfterSeconds(answer.clock.retryAfter) * 1000;
}

function refused(state: EngineState, answer: EngineAnswer, body: JsonBody, rule: RefusalRule): EngineStep {
  const received = answer.clock.receivedAtMs;
  let next = state;
  let poll: PollOutput = rule.poll ?? 'keep';
  if (rule.legacy) {
    next = { ...next, mode: 'legacy', sessionless: false, delivery: null, serverChannel: null, smsFallback: false, block: null, usedUp: false, newCodeSeen: false, capAtMs: null };
  }
  if (rule.gone) next = { ...next, block: 'gone', needsFreshSend: true };
  if (rule.block) next = { ...next, block: rule.block };
  const at = body.resendAvailableAt;
  if (rule.takeResendAt && typeof at === 'string' && parseIso(at) !== null && next.delivery) {
    next = storeResendAt(next, { ...next.delivery, resendAt: at }, received);
  }
  if (rule.inProgress) {
    const delivery = next.delivery ? { ...next.delivery, status: 'pending' as const } : null;
    const newCodeSeen = next.newCodeSeen || next.usedUp;
    if (next.sendInProgressCount < MAX_SEND_IN_PROGRESS_BUDGETS) {
      // A fresh poll budget for this answer (round 3 decision 2).
      const sendInProgressCount = next.sendInProgressCount + 1;
      next = { ...next, inProgress: true, pollStopped: false, delivery, sendInProgressCount, newCodeSeen };
    } else {
      // The cap (round 4 decision 2, R12j): no poll, so not busy, and the line reads unknown.
      next = { ...next, inProgress: false, pollStopped: true, delivery, newCodeSeen };
      poll = 'stop';
    }
  }
  if (rule.takeDelivery && isObject(body.delivery)) {
    next = storeDelivery(next, body, received);
    poll = pollRule(next);
    next = withPoll(next, poll);
  }
  if (rule.wait) next = { ...next, retryUntilMs: received + waitMs(rule, answer) };
  if (rule.errorKey) {
    next = { ...next, error: engineError(rule.errorKey, rule.serverMessage ? stringField(body, 'message') : null) };
  }
  return stepOf(next, { effect: rule.effect ?? 'none', poll, requestId: 'clear' });
}

export function resendAnswered(state: EngineState, answer: EngineAnswer, attempt: 1 | 2): EngineStep {
  const lost = noCoreAnswer(answer);
  if (lost) return unanswered(state, lost, attempt, answer.clock.receivedAtMs);
  if (answer.kind !== 'http') return stepOf(state);
  const body = answer.body ?? {};
  // A 200 about another challenge is not about the code on screen. It is still
  // Core's answer: the id is spent and nothing is left waiting (M5-SEC-06).
  if (answer.status === 200 && typeof body.challengeId === 'string' && body.challengeId !== state.challengeId) {
    const settled = { ...state, pendingRequestId: null, pendingRequestIdAtMs: null, retryPending: false, inProgress: false };
    return stepOf(settled, { requestId: 'clear' });
  }
  if (endsSession(body)) return stepOf(state, { effect: 'endSession', requestId: 'clear' });
  const base: EngineState = {
    ...learnOffset(state, answer.clock),
    pendingRequestId: null,
    pendingRequestIdAtMs: null,
    retryPending: false,
    inProgress: false,
  };
  if (answer.status === 200 && isEngineAnswer(body)) return resent(base, body, answer.clock.receivedAtMs);
  return refused(base, answer, body, resendRefusalRule(answer.status, body, answer.clock.retryAfter));
}
