// ─── What the engine panel says on its own, beyond its regions ───────────────
//
// Two one-off announcements, read off successive views (design M5 5.4):
//
//   - the ready text, when a wait (countdown or retryWait) ends in a ready
//     control. It names the control on screen (round 4 decision 4, A11Y-01):
//     "You can send a new code now." when the only control is the "Send a
//     new code" primary, else "You can resend the code now.". Every platform
//     hears it through the announce call;
//   - a resend note (limit, paused, the day's budget: R10, R11, R14b), once
//     when it appears or changes (round 4 decision 6, A11Y-03). The polite
//     path only, never a second alert: iOS through the announce call (these
//     keys); Android through the note's own polite live region, mounted empty
//     and filled after the settle (screens/ContactResendNote.tsx), so nothing
//     here.
//
// A rebuild with the same view says nothing. Pure: the hook speaks the keys.

import type { EngineView } from './contact-engine-view';

const WAITING: ReadonlyArray<EngineView['resend']> = ['countdown', 'retryWait'];

/** The ready text for the control the person now has (decision 4). */
export const readyTextKey = (view: EngineView): string =>
  view.primary === 'resendNew' ? 'contact.delivery.sendNewReady' : 'contact.delivery.resendReady';

/** Feeds each view in turn; returns the keys to announce now, in order. */
export function createEngineAnnouncements(platform: string): (view: EngineView) => string[] {
  let waited = false;
  let note: string | null = null;
  return (view) => {
    const said: string[] = [];
    if (waited && view.resend === 'ready') said.push(readyTextKey(view));
    waited = WAITING.includes(view.resend);
    if (view.resendNoteKey !== null && view.resendNoteKey !== note && platform === 'ios') said.push(view.resendNoteKey);
    note = view.resendNoteKey;
    return said;
  };
}
