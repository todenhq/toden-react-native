// ─── A passed check holds its tick before the flow moves on ─────────────────
//
// "Checking your {document}" and "Checking your selfie" used to cut straight
// to the next step the moment the server said yes, so the person never saw
// that the check had passed. Now the loader turns into the tick a taken selfie
// shows (components/CheckPassedMark.tsx), the tick stays for the hold below,
// and only then does the flow move on. The hold is the same under reduced
// motion (the tick fades in rather than popping), so the person still sees
// it. A failed check never comes here: it keeps the review, as before.
// Mirrors the web SDK's hooks/useCheckPassedHold.ts and Flutter's
// CheckPassedHold. Kept apart from React Native so it can be tested on node.

/** How long the tick stays: a pause long enough for the person to take in
 *  that the check passed before the flow moves on (user, 2026-12-11: 800ms
 *  went by before anyone could read it). */
export const CHECK_PASSED_HOLD_MS = 1600;

/** Runs `next` once the hold is over. Returns a cancel for an unmount in the middle. */
export function afterCheckPassedHold(next: () => void, ms: number = CHECK_PASSED_HOLD_MS): () => void {
  const timer = setTimeout(next, ms);
  return () => clearTimeout(timer);
}
