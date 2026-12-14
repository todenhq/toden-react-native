// ─── Where focus goes when the resend control leaves the screen ──────────────
//
// The resend control is a button while a resend can happen, and a note or
// nothing once it cannot (a limit or pause, a 404, a 410) or once the
// used-up primary is the same action. A screen-reader user on that button
// would otherwise be dropped at the top of the sheet (review A5, M5R2-05).
// React Native reports no accessibility-focus events, so the step cannot
// see whether the button held focus. It hands off only after a change the
// person caused (review M5R3-A11Y-04): a tap on the resend control or the
// primary, then the answer to it (`createResendFocusWatch`). A timer or a
// poll taking the button away moves nothing. The target is web's
// `focusTargetAfterResend`: the code field when it takes a code, else the
// primary, else (the primary is disabled at that commit, for example while a
// check is out, and may not take screen-reader focus) the step heading
// (round 5, M5R4-A11Y-F6, web's M5R2-07). Pure; jest drives it
// (screens/useResendFocusHandoff.ts binds it).

import type { EngineView } from './contact-engine-view';

export type ResendControlShape = 'button' | 'note' | 'none';

/** What screens/ContactResendControl.tsx renders for this view. */
export function resendControlShape(view: EngineView, busy: boolean): ResendControlShape {
  const { resend } = view;
  if (resend === 'hidden' || resend === 'none' || resend === 'legacy') return view.resendNoteKey ? 'note' : 'none';
  // The used-up primary already is "Send a new code" (the resend); busy still shows.
  return resend === 'ready' && !busy && view.primary === 'resendNew' ? 'none' : 'button';
}

/** Where focus goes when the control changes shape, or null to leave it. */
export function resendFocusTarget(
  before: ResendControlShape,
  after: ResendControlShape,
  codeField: EngineView['codeField'],
  primaryUsable = true,
): 'code' | 'primary' | 'heading' | null {
  if (before !== 'button' || after === 'button') return null;
  if (codeField === 'enabled') return 'code';
  return primaryUsable ? 'primary' : 'heading';
}

/**
 * The hand-off rule over successive commits. `tapped()` marks the person's
 * tap; `commit()` runs once per commit with what it rendered. The mark stands
 * while a request is out (`busy`) and is spent on the first commit after it,
 * whether or not that commit took the button away, so a later change made by
 * a timer or a poll hands nothing on.
 */
export function createResendFocusWatch(initial: ResendControlShape) {
  let before = initial;
  let tapped = false;
  return {
    tapped(): void {
      tapped = true;
    },
    commit(
      shape: ResendControlShape,
      busy: boolean,
      codeField: EngineView['codeField'],
      primaryUsable = true,
    ): 'code' | 'primary' | 'heading' | null {
      const target = tapped ? resendFocusTarget(before, shape, codeField, primaryUsable) : null;
      before = shape;
      if (target !== null || !busy) tapped = false;
      return target;
    },
  };
}

/** The primary may take screen-reader focus: not loading, not natively disabled (round 5, F6). */
export const isPrimaryUsable = (flowBusy: boolean, primaryDisabled: boolean): boolean => !flowBusy && !primaryDisabled;

/**
 * What the step hands the focus hand-off, as plain values (round 6, QA5-03):
 * the mode (which also decides whether the title is a heading, the focus
 * fallback), the control's shape, whether a request is out, the code field's
 * state and whether the primary can take focus.
 */
export function handoffInputs(input: {
  engineMode: boolean;
  challengeId: string | null;
  view: EngineView;
  resendBusy: boolean;
  flowBusy: boolean;
  primaryDisabled: boolean;
}) {
  const { engineMode, challengeId, view, resendBusy, flowBusy, primaryDisabled } = input;
  return {
    engineMode,
    shape: engineMode && challengeId ? resendControlShape(view, resendBusy) : ('none' as ResendControlShape),
    busy: resendBusy,
    codeField: view.codeField,
    primaryUsable: isPrimaryUsable(flowBusy, primaryDisabled),
  };
}

/** The fields of the step's flow (screens/useContactCodeFlow.ts) the hand-off reads. */
export interface HandoffFlow {
  engineMode: boolean;
  busy: boolean;
  engine: { busy: boolean };
}

/**
 * The step's call, with no per-field mapping left at the call site (round 7,
 * QA6-01): the mode, the step's busy flag and the engine's are read from the
 * flow here. `contactHandoffInputs` pins this function's own mapping: a
 * constant mode, busy flag, challenge or `primaryDisabled`, or a swapped busy
 * field, fails it. The call site is not pinned: a field the step sets after
 * the spread, and how the step computes `primaryDisabled`, are untested (RN
 * CLAUDE.md, round 8, QA7-04).
 */
export const contactHandoff = (flow: HandoffFlow, view: EngineView, challengeId: string | null, primaryDisabled: boolean) =>
  handoffInputs({
    engineMode: flow.engineMode,
    challengeId,
    view,
    resendBusy: flow.busy || flow.engine.busy,
    flowBusy: flow.busy,
    primaryDisabled,
  });
