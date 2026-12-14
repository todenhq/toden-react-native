// ─── The engine bound to the api, the timers and the step ────────────────────
//
// Everything the contact step's engine hook does that is not React: it owns
// the engine state, runs the send, resend and status calls through the
// reducer, drives the delivery poller, the one automatic resend retry with the
// SAME clientRequestId (contact-engine-retry.ts), the stale-answer drop (an
// answer for a challenge no longer on screen is never reduced), and hands
// each effect back to the step through callbacks. Kept free of React so jest
// (node, no renderer) can drive it end to end; screens/useContactEngine.ts
// binds it.
//
// One code request at a time (review M5-SEC-02): while a resend is in flight,
// waits on its retry, or the engine's own send waits on a check, `busy()` is
// true and a tapped `send()` is refused. Checks and resends (round 3 decision
// 3): a check may run during a resend; the retry waits behind it for at most
// 15 s; a send the engine asks for itself (fallback, fresh) waits for the
// check and runs once, unless the check verified, the session ended, the step
// unmounted or the challenge changed (`checkSettled`), and for at most 15 s
// from when it was queued (round 4 decision 3). One poll budget per
// `pollBudgetKey` (M5-SEC-03, decision 2).

import type { EngineAnswer } from './contact-engine-answer';
import { INITIAL_ENGINE_STATE, pollBudgetKey, type EngineEvent, type EngineState, type EngineStep } from './contact-engine-model';
import { engineGeneration, engineStep } from './contact-engine-state';
import { engineView } from './contact-engine-view';
import { POLL_INTERVAL_MS, createChallengePoller, defaultPollTimers, type PollTick } from './challenge-poller';
import { WHATSAPP_WATCH_DELAYS_MS, watchesWhatsapp } from './contact-engine-watch';
import { keptRequestId, newClientRequestId } from './contact-request-id';
import { RETRY_BEHIND_CHECK_MAX_MS, scheduleRetry, type ScheduledRetry } from './contact-engine-retry';
import { sendAnswerOf, transportAnswer } from '../services/contactEngineApi';
import type { EngineDriver, EngineDriverDeps } from './contact-engine-driver-types';
import { createEngineLeaves } from './contact-engine-leaves';
import { createBearerHold } from './contact-engine-bearer';

export type { CheckOutcome, EngineDriver, EngineDriverApi, EngineDriverDeps } from './contact-engine-driver-types';

export function createContactEngineDriver(deps: EngineDriverDeps): EngineDriver {
  const timers = deps.timers ?? defaultPollTimers;
  const now = deps.now ?? Date.now;
  let state: EngineState = INITIAL_ENGINE_STATE;
  let inFlight = 0;
  let disposed = false;
  let retry: ScheduledRetry | null = null;
  /** The challenge an engine send was asked for while a check was out, and its 15 s limit. */
  let queued: { challengeId: string | null; limit: unknown } | null = null;
  /** The tap's channel switch, kept for its automatic retry. */
  let tapSwitch: 'sms' | undefined;
  /** A sessionless code's bearer (4.9.0), memory only (lib/contact-engine-bearer.ts). */
  const bearer = createBearerHold();

  const track = (delta: number): void => {
    inFlight += delta;
    deps.onChange();
  };
  const clearRetry = (): void => {
    retry?.cancel();
    retry = null;
  };
  /** Takes the queued send off the queue (its limit with it) and returns it. */
  const unqueue = (): typeof queued => {
    const was = queued;
    if (was) timers.clear(was.limit);
    queued = null;
    return was;
  };
  /**
   * Round 4 decision 3 (M5-SEC-14): a check still out 15 s after the send was
   * queued drops it. Nothing is sent, reduced or written: the screen already
   * shows the ready state the answer left, and the person taps.
   */
  const queue = (): void => {
    const limit = timers.set(() => {
      if (unqueue()) deps.onChange();
    }, RETRY_BEHIND_CHECK_MAX_MS);
    queued = { challengeId: state.challengeId, limit };
  };
  const ended = (answer: EngineAnswer): boolean =>
    answer.kind === 'http' && answer.error != null && deps.endsSession(answer.error);
  const pending = (): boolean => inFlight > 0 || retry?.active() === true || queued !== null;

  // A WhatsApp code Core may still text instead is asked about with backoff, a minute in all.
  const intervalFor = (polled: number) => (watchesWhatsapp(state) ? WHATSAPP_WATCH_DELAYS_MS[polled] ?? POLL_INTERVAL_MS : POLL_INTERVAL_MS);
  const poller = createChallengePoller({ tick, onExhausted: () => apply(reduce({ type: 'pollExhausted' }), false), timers, intervalFor });
  /** dispose() stops the poll; resume() restarts it under the same key when still wanted (lib/contact-engine-leaves.ts). */
  const leaves = createEngineLeaves(poller);

  const reduce = (event: EngineEvent): EngineStep => engineStep(state, event, deps.context);

  function apply(step: EngineStep, writesAlert: boolean): void {
    if (step.state.challengeId !== state.challengeId) clearRetry();
    state = step.state;
    bearer.follow(state);
    // One budget per code, and a fresh one per 409 send_in_progress (decision 2).
    if (step.poll === 'start') poller.start(pollBudgetKey(state));
    if (step.poll === 'stop' || step.effect === 'endSession') poller.stop();
    if (step.clearCode) deps.clearCode();
    if (writesAlert) deps.writeError(state, now());
    // A check out holds the engine's own send: it runs once the check answers.
    if (step.effect === 'fallbackSend' || step.effect === 'freshSend') {
      if (deps.stepBusy()) queue();
      else deps.send();
    }
    if (step.effect === 'retrySameRequest' && state.pendingRequestId && state.challengeId) {
      const id = state.pendingRequestId;
      const challengeId = state.challengeId;
      retry = scheduleRetry({
        timers,
        now,
        checking: deps.stepBusy,
        fire: () => void attempt(2, id, challengeId),
        // No alert: the check that held it owns the slot when it answers.
        drop: (atMs) => apply(reduce({ type: 'retryDropped', atMs }), false),
      });
    }
    deps.onChange();
  }

  async function tick(): Promise<PollTick> {
    if (pending() || deps.stepBusy()) return 'skip';
    const challengeId = state.challengeId;
    if (challengeId === null || state.mode !== 'engine') return 'stop';
    const generation = engineGeneration(state);
    const left = leaves.count();
    // Not counted as busy: a resend tap during a poll goes ahead, and this
    // answer is then dropped by its generation.
    const token = bearer.tokenFor(challengeId);
    const answer = await deps.api
      .contactChallengeStatus(challengeId, deps.sessionId(), ...(token ? [token] : []))
      .catch((err: unknown) => transportAnswer(err, now()));
    // Out at a disposal: dropped even after resume, whose own chain polls (QA7-01).
    if (disposed || leaves.count() !== left || state.challengeId !== challengeId || ended(answer)) return 'stop';
    const step = reduce({ type: 'statusAnswered', answer, generation });
    state = step.state;
    bearer.follow(state);
    deps.onChange();
    return step.poll === 'stop' ? 'stop' : 'continue';
  }

  async function attempt(n: 1 | 2, id: string, challengeId: string): Promise<void> {
    const sessionId = deps.sessionId();
    const switchTo = tapSwitch;
    track(1);
    const answer = await deps.api
      .contactResend({
        challengeId, ...(sessionId ? { sessionId } : {}), clientRequestId: id, ...(switchTo ? { switchTo } : {}),
        ...bearer.resendFields(challengeId, state.codeLength),
      })
      .catch((err: unknown) => transportAnswer(err, now()));
    track(-1);
    // An answer for a challenge no longer on screen: refusals carry no id, so the tag catches them.
    if (disposed || state.challengeId !== challengeId) return;
    if (ended(answer)) return poller.stop(); // the session is over: no status call after it (QA8-04)
    apply(reduce({ type: 'resendAnswered', answer, attempt: n }), true);
  }

  return {
    state: () => state,
    view: (nowMs = now()) => engineView(state, { nowMs }),
    busy: pending,

    async send(body) {
      if (pending()) return null;
      track(1);
      const answer = await sendAnswerOf(deps.api.contactSendTimed(body), now);
      track(-1);
      if (disposed) return null;
      if (ended(answer)) {
        poller.stop(); // no status call after the session ended (QA8-04)
        return null;
      }
      const step = reduce({ type: 'sendAnswered', answer });
      // Before apply: the bearer this answer handed out (or Core's repeat kept) is held when the poll starts.
      bearer.sendAnswered(answer, step.state);
      apply(step, true);
      return step;
    },

    async resend(switchTo) {
      const tap = engineView(state, { nowMs: now() }).resendTap;
      if ((tap !== 'resend' && tap !== 'resendSameId') || pending() || deps.stepBusy()) return;
      const challengeId = state.challengeId;
      if (challengeId === null) return;
      tapSwitch = switchTo;
      // One id per tap; the one Core never answered is reused while it still stands (M5-SEC-06),
      // except across a channel switch, which is a new request.
      const kept = switchTo ? null : keptRequestId(state, now());
      const id = kept ?? newClientRequestId(deps.mintRequestId);
      apply(reduce({ type: 'resendStarted', requestId: id }), true);
      await attempt(1, id, challengeId);
    },

    codeUsedUp(checkedEpoch) {
      apply(reduce({ type: 'codeUsedUp', checkedEpoch }), false);
    },

    checkSettled(outcome) {
      const asked = unqueue(); // cleared first, so the send itself is not refused as busy
      if (asked === null) return;
      deps.onChange();
      if (outcome === 'answered' && !disposed && asked.challengeId === state.challengeId) deps.send();
    },

    resume() {
      disposed = false;
      leaves.back(state);
      deps.onChange(); // the state a disposal settled is what the step now shows
    },

    dispose() {
      disposed = true;
      unqueue();
      leaves.leave();
      clearRetry();
      // The retry will never run, and an attempt out now is not reduced, so
      // settle what they waited on: not busy, the id stamped for the 60 s rule
      // (round 6, M5-SEC6-01). Nothing is published; resume() does that.
      if (state.retryPending) state = reduce({ type: 'retryDropped', atMs: now() }).state;
    },
  };
}
