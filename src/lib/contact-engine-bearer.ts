// ─── A sessionless code's bearer, held in memory ─────────────────────────────
//
// Core answers the sessionless send that creates a phone code with
// `resendToken` (4.9.0, Core PR #873); resend, "Text me instead" and the
// delivery reads of that code need it. The driver keeps it here, beside the
// challenge it came with, and nowhere else: never in the engine state, in
// storage, in a log or in a journey event. Core's repeat of the send answers
// the same code with no bearer, so the one held stays; any other send answer,
// and any state that leaves that sessionless code (a fallback to today's
// send, a new code), drops it. Mirrors web lib/contact-engine-bearer.ts and
// Flutter config/contact_engine_bearer.dart.

import { resendTokenOf, type EngineAnswer } from './contact-engine-answer';
import type { EngineState } from './contact-engine-model';

export interface SessionlessFields {
  resendToken?: string;
  codeLength?: number;
}

export function createBearerHold() {
  let held: { challengeId: string; token: string } | null = null;
  const opens = (state: EngineState): boolean =>
    state.mode === 'engine' && state.sessionless && state.challengeId !== null;
  const tokenFor = (challengeId: string): string | undefined =>
    held !== null && held.challengeId === challengeId ? held.token : undefined;

  return {
    /** A send answer was reduced to `state`: hold the bearer it handed out, or keep the one for the same code. */
    sendAnswered(answer: EngineAnswer, state: EngineState): void {
      const ok = answer.kind === 'http' && answer.status >= 200 && answer.status < 300;
      const token = ok ? resendTokenOf(answer.body) : null;
      const kept = held;
      held = null;
      if (!opens(state) || state.challengeId === null) return;
      if (token) held = { challengeId: state.challengeId, token };
      else if (kept?.challengeId === state.challengeId) held = kept;
    },

    /** Any other reduction: a state that no longer holds the bearer's sessionless code drops it. */
    follow(state: EngineState): void {
      if (!opens(state) || held?.challengeId !== state.challengeId) held = null;
    },

    /** The bearer for `challengeId`, when one is held for it. */
    tokenFor,

    /** What a sessionless code's resend adds: its bearer and the length its send asked for (Core reads it from the body). */
    resendFields(challengeId: string, codeLength: number | null): SessionlessFields {
      const token = tokenFor(challengeId);
      if (!token) return {};
      return { resendToken: token, ...(codeLength !== null ? { codeLength } : {}) };
    },
  };
}

export type BearerHold = ReturnType<typeof createBearerHold>;
