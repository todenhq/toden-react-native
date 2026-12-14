// ─── The contact step's code check, as plain code ────────────────────────────
//
// What happens when a code is submitted (the last digit's auto-submit or the
// Verify primary), split from screens/useContactCodeFlow.ts so jest can run
// every decision without a renderer (review M5-QA2-03, round 3 decision 4):
//
//   - the lock: legacy keeps 4.5.0's used-up lock (the code reducer's flag);
//     engine mode reads the engine's field instead (`codeLocked`);
//   - the guard: a challenge, an unlocked field and a full code;
//   - the call, through the gate's `check()`, which runs beside a resend and
//     is held back only by a send or another check (round 3 decision 3);
//   - a used-up answer: in engine mode the engine is told (`codeUsedUp`, its
//     primary becomes the resend) and the alert keeps today's words; legacy
//     keeps the code reducer's own handling. The mode is read when the answer
//     lands, since a resend 404 may have turned the step legacy meanwhile;
//   - round 4 decision 1: the check records the code epoch as it starts. A
//     used-up answer about a code a resend replaced meanwhile (`isStaleCheck`)
//     does not lock: the field empties and stays enabled, the alert says the
//     code is no longer valid, and the engine is not told;
//   - one `checkSettled` per check that ran, so a queued engine send runs
//     after a check that answered and never after one that verified.

import { codeUsedUpMessage, isCodeUsedUp } from '../services/contactErrors';
import type { CodeEntryEvent } from './contact-code-state';
import type { CheckOutcome } from './contact-engine-driver-types';
import type { EngineView, PrimaryView } from './contact-engine-view';
import type { StepGate } from './contact-step-gate';
import type { ContactEngineBinding } from './contact-engine-binding';
import type { TextFn } from '../i18n/types';

export type { CheckOutcome } from './contact-engine-driver-types';

/** The engine as a check sees it: every read is live (lib/contact-engine-binding.ts). */
export type CheckEngine = Pick<ContactEngineBinding, 'isEngineMode' | 'liveCodeEpoch' | 'isStaleCheck' | 'codeUsedUp' | 'checkSettled'>;

export interface CodeCheckDeps {
  gate: Pick<StepGate, 'check'>;
  /** `POST /contact/check`; resolves with the proof token. */
  request: (challengeId: string, code: string) => Promise<string>;
  /** Keeps the proof and moves the flow on. */
  verified: (token: string) => void;
  /** The step's session-end helper; true when the flow has ended. */
  endsSession: (err: unknown) => boolean;
  engine: CheckEngine;
  dispatch: (event: CodeEntryEvent) => void;
  t: TextFn;
}

export interface CheckInput {
  challengeId: string | null;
  code: string;
  codeLength: number;
  locked: boolean;
}

/** The field takes no code: the engine's view in engine mode, today's used-up flag in legacy. */
export function codeLocked(engineMode: boolean, codeField: EngineView['codeField'], usedUp: boolean): boolean {
  return engineMode ? codeField !== 'enabled' : usedUp;
}

export function createCodeCheck(deps: CodeCheckDeps): (input: CheckInput) => Promise<void> {
  /** Engine mode, a used-up answer: a lock for the code on screen, a wrong code for one a resend replaced. */
  function engineUsedUp(checkedEpoch: number): void {
    deps.dispatch({ type: 'typed', code: '' });
    if (deps.engine.isStaleCheck(checkedEpoch)) {
      // Core reset the attempts when it promoted the resent code (round 4, QA3-01).
      deps.dispatch({ type: 'sendFailed', message: deps.t('contact.error.codeInvalid') });
      return;
    }
    // The engine locks the field and owns the way out; the alert keeps today's words.
    deps.engine.codeUsedUp(checkedEpoch);
    deps.dispatch({ type: 'sendFailed', message: codeUsedUpMessage(deps.t) });
  }

  async function run(challengeId: string, code: string): Promise<void> {
    let outcome: CheckOutcome = 'answered';
    // The code this check is about, read live as it starts (round 4 decision 1).
    const checkedEpoch = deps.engine.liveCodeEpoch();
    deps.dispatch({ type: 'request' });
    try {
      const token = await deps.request(challengeId, code);
      outcome = 'verified';
      deps.verified(token);
    } catch (err) {
      // The last attempt declined the session (`declineOnLastAttempt`).
      if (deps.endsSession(err)) {
        outcome = 'sessionEnded';
      } else if (deps.engine.isEngineMode() && isCodeUsedUp(err)) {
        engineUsedUp(checkedEpoch);
      } else {
        deps.dispatch({ type: 'checkFailed', err, t: deps.t });
      }
    } finally {
      deps.engine.checkSettled(outcome);
    }
  }

  return async ({ challengeId, code, codeLength, locked }) => {
    if (!challengeId || locked || code.length !== codeLength) return;
    await deps.gate.check(() => run(challengeId, code));
  };
}

/** What the primary button runs. */
export function primaryAction(input: {
  challengeId: string | null;
  engineMode: boolean;
  /** The code reducer's used-up flag (legacy). */
  usedUp: boolean;
  primary: PrimaryView;
}): 'send' | 'check' | 'resend' {
  if (!input.challengeId) return 'send';
  if (!input.engineMode) return input.usedUp ? 'send' : 'check';
  if (input.primary === 'verify') return 'check';
  return input.primary === 'resendNew' ? 'resend' : 'send';
}
