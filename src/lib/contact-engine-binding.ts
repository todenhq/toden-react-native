// ─── What the step sees of the engine driver ─────────────────────────────────
//
// The binding screens/useContactEngine.ts hands the step: the view and the
// field's remount epoch as of this render, and every call the step makes,
// each read from the driver's LIVE state when it runs. Kept out of the hook
// as a plain function so jest (node, no renderer) pins it: a binding that
// dropped `codeUsedUp` or misread the mode would otherwise pass every test
// (review M5-QA3-02, mutant R4c; round 4 decision 7).

import type { CheckOutcome, EngineDriver } from './contact-engine-driver-types';
import { isStaleCheck, type EngineStep } from './contact-engine-model';
import type { EngineView } from './contact-engine-view';
import type { ContactSendBody } from '../services/contactEngineApi';

export interface ContactEngineBinding {
  view: EngineView;
  /** The field's remount epoch (bumped by each code sent), at render. */
  codeEpoch: number;
  /** A send or resend is in flight, a resend waits on its retry, or a send is queued (at render). */
  busy: boolean;
  /** The same, read now: for a guard that runs between renders. */
  isBusy: () => boolean;
  /** Engine mode, read now (a check's answer may land after a resend 404). */
  isEngineMode: () => boolean;
  /** The code epoch, read now: what a check records when it starts (round 4 decision 1). */
  liveCodeEpoch: () => number;
  /** A check made for `checkedEpoch` is about a code a resend has since replaced. */
  isStaleCheck: (checkedEpoch: number) => boolean;
  send(body: ContactSendBody): Promise<EngineStep | null>;
  resend(): void;
  /** "Text me instead": `/contact/resend` with `switchTo: 'sms'`. */
  textInstead(): void;
  /** A check said the code it checked is used up. */
  codeUsedUp(checkedEpoch?: number): void;
  /** A check has answered: a queued engine send runs (or is dropped). */
  checkSettled(outcome: CheckOutcome): void;
}

export function bindEngine(driver: EngineDriver): ContactEngineBinding {
  return {
    view: driver.view(),
    codeEpoch: driver.state().codeEpoch,
    busy: driver.busy(),
    isBusy: driver.busy,
    isEngineMode: () => driver.state().mode === 'engine',
    liveCodeEpoch: () => driver.state().codeEpoch,
    isStaleCheck: (checkedEpoch) => isStaleCheck(driver.state(), checkedEpoch),
    send: (body) => driver.send(body),
    resend: () => void driver.resend(),
    textInstead: () => void driver.resend('sms'),
    codeUsedUp: (checkedEpoch) => driver.codeUsedUp(checkedEpoch),
    checkSettled: (outcome) => driver.checkSettled(outcome),
  };
}
