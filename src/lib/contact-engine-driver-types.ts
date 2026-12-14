// ─── The engine driver's surface ──────────────────────────────────────────────
//
// What lib/contact-engine-driver.ts needs from the step and gives back to it,
// split from the driver (200-line rule). Read the driver for the rules.

import type { EngineAnswer } from './contact-engine-answer';
import type { EngineContext, EngineState, EngineStep } from './contact-engine-model';
import type { EngineView } from './contact-engine-view';
import type { PollTimers } from './challenge-poller';
import type { ContactResendBody, ContactSendBody, TimedSend } from '../services/contactEngineApi';

/** How a check that ran ended: only `answered` lets a queued engine send go. */
export type CheckOutcome = 'answered' | 'verified' | 'sessionEnded';

export interface EngineDriverApi {
  contactSendTimed(body: ContactSendBody): Promise<TimedSend>;
  contactResend(body: ContactResendBody): Promise<EngineAnswer>;
  contactChallengeStatus(challengeId: string, sessionId?: string, challengeToken?: string): Promise<EngineAnswer>;
}

export interface EngineDriverDeps {
  api: EngineDriverApi;
  context: EngineContext;
  sessionId: () => string | undefined;
  /** A check (or another step call) is in flight: the poll skips, resend waits. */
  stepBusy: () => boolean;
  /** The step's session-end helper; true when the flow has ended. */
  endsSession: (err: unknown) => boolean;
  /** The step's send (today's body, the channel in use): fallback and fresh sends. */
  send: () => void;
  /** Empty the code field (the epoch moved, so the field remounts). */
  clearCode: () => void;
  /** Writes the step's one alert from the state's error (none clears it), as it reads at `nowMs`. */
  writeError: (state: EngineState, nowMs: number) => void;
  onChange: () => void;
  timers?: PollTimers;
  now?: () => number;
  mintRequestId?: () => string;
}

export interface EngineDriver {
  state(): EngineState;
  view(nowMs?: number): EngineView;
  /** A send or resend is in flight, a resend waits on its retry, or an engine send waits on a check. */
  busy(): boolean;
  /** Null when refused (a request is out) or when the answer ends the session. */
  send(body: ContactSendBody): Promise<EngineStep | null>;
  /** `switchTo: 'sms'` is "Text me instead": the same challenge, its code by SMS. */
  resend(switchTo?: 'sms'): Promise<void>;
  /** A check said the code is used up; `checkedEpoch` is the code it checked (round 4). */
  codeUsedUp(checkedEpoch?: number): void;
  /** A check on the step has answered: releases (or, unless `answered`, drops) a queued engine send. */
  checkSettled(outcome: CheckOutcome): void;
  resume(): void;
  dispose(): void;
}
