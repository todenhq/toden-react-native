// ─── The contact step's wiring, as plain code ────────────────────────────────
//
// What screens/useContactCodeFlow.ts binds, split out so jest (node, no
// renderer) runs it (review M5-QA3-02, round 4 decision 7). The hook hands
// whole objects (the gate, the engine binding, the code entry, the dispatch)
// and keeps no per-field lambdas of its own, so a mutant in the wiring lands
// here, under test:
//
//   - `sendActions`: a person's send is a gate tap (refused while anything is
//     out); the engine's own fallback or fresh send runs through the gate's
//     `run`, because the driver already held it behind any check;
//   - `codeActions`: the lock (legacy keeps 4.5.0's used-up flag), the check
//     with that lock, the primary button's action, and the sent code length;
//   - `codePanelKeys`: legacy keys the panel on the challenge, as 4.5.0 did;
//     engine mode keeps the panel and remounts only the field (review QA3-06).

import { sentCodeLength, type PhoneOtpChannel } from '../config/contact';
import type { TextFn } from '../i18n/types';
import { codeLocked, createCodeCheck, primaryAction, type CodeCheckDeps } from './contact-code-check';
import type { CodeEntryEvent, CodeEntryState } from './contact-code-state';
import type { ContactEngineBinding } from './contact-engine-binding';
import type { StepGate } from './contact-step-gate';

export function sendActions(gate: StepGate, sendNow: (switchTo?: PhoneOtpChannel, automatic?: boolean) => Promise<void>) {
  return {
    /** A tap; `switchTo` re-sends over the other channel when the first one didn't land. */
    send: (switchTo?: PhoneOtpChannel): Promise<void> => gate.tap(() => sendNow(switchTo)),
    /** The engine's own fallback or fresh send: counted, never refused as a tap. */
    // `automatic`: no press asked for it, so it never carries the WhatsApp opt-in.
    sendAgain: (): void => void gate.run(() => sendNow(undefined, true)),
  };
}

export interface CodeActionsDeps {
  gate: StepGate;
  engine: ContactEngineBinding;
  entry: CodeEntryState;
  /** The length the workflow asked for; the server's answer may say otherwise. */
  configuredLength: number;
  request: CodeCheckDeps['request'];
  verified: CodeCheckDeps['verified'];
  endsSession: CodeCheckDeps['endsSession'];
  dispatch: (event: CodeEntryEvent) => void;
  t: TextFn;
  /** The step's send tap (the used-up primary in legacy, a `sendNew` primary). */
  send: () => Promise<void>;
}

export function codeActions(deps: CodeActionsDeps) {
  const { engine, entry } = deps;
  const { view } = engine;
  const engineMode = view.mode === 'engine';
  // What the server actually sent, which its pinned workflow decides.
  const codeLength = sentCodeLength(view.codeLength ?? undefined, deps.configuredLength);
  const locked = codeLocked(engineMode, view.codeField, entry.usedUp);
  const run = createCodeCheck({
    gate: deps.gate,
    request: deps.request,
    verified: deps.verified,
    endsSession: deps.endsSession,
    engine,
    dispatch: deps.dispatch,
    t: deps.t,
  });
  const check = (code: string): Promise<void> => run({ challengeId: view.challengeId, code, codeLength, locked });

  const primary = (): void => {
    const action = primaryAction({ challengeId: view.challengeId, engineMode, usedUp: entry.usedUp, primary: view.primary });
    if (action === 'check') return void check(entry.code);
    if (action === 'resend') return engine.resend();
    return void deps.send();
  };

  return { engineMode, codeLength, locked, check, primary };
}

/** The code panel's key and the field's key (the field also remounts per focus hand-off). */
export function codePanelKeys(input: {
  engineMode: boolean;
  challengeId: string | null;
  codeEpoch: number;
  fieldFocus: number;
}): { panel: string; field: string } {
  const { engineMode, challengeId, codeEpoch, fieldFocus } = input;
  // Legacy: 4.5.0's `key={challengeId}`, so a replayed challenge does not remount (QA3-06).
  if (!engineMode) return { panel: String(challengeId), field: String(challengeId) };
  const field = `${challengeId}/${codeEpoch}`;
  return { panel: 'engine', field: fieldFocus ? `${field}#${fieldFocus}` : field };
}
