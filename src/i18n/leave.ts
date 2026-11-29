// ---------------------------------------------------------------------------
// "Leave verification?", asked before the flow closes mid-verification
// (components/LeaveConfirmSheet.tsx). Not customisable (the shared list,
// sdk-flutter/test/customisable_texts_vectors.json, does not carry them): the
// editor's list stays at its 300 cap (user decision 2026-11-29).
//
// Mirrors the web SDK's i18n/groups/general-leave.ts: the same keys, the same
// wording byte for byte, pinned by stepTexts.test.ts and leaveConfirm.test.ts.
// ---------------------------------------------------------------------------

/** Key to its default wording (the web SDK's, byte for byte). */
export const LEAVE_TEXTS: Readonly<Record<string, string>> = {
  'general.leave.title': 'Leave verification?',
  'general.leave.description': 'Your progress is saved, so you can come back and finish later.',
  'general.leave.description.unsaved': "Your progress won't be saved, so you'll need to start again.",
  'general.leave.stay': 'Keep going',
  'general.leave.confirm': 'Leave',
};
