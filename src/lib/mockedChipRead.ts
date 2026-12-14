// ---------------------------------------------------------------------------
// The mocked chip read (user, 2026-12-12: "on sandbox, the NFC scan should be
// mocked. so after scanning passport, it shows the next screen with scan the
// photo page already ticked, and then clicking continue just works without a
// passport").
//
// Where `chipReadMocked` says so (lib/testResult.ts), the chip step's Continue
// plays the end of a successful read instead of opening the reader: the ring
// full with its tick, felt, for the moment a real read shows it, then the
// success panel. Nothing here touches the reader, NFC permission or the
// anti-clone challenge, so it works on a phone without NFC or with it off.
// Core then records a canned authentic read from its test data
// (`chip: { simulated: true }`, store/submit.ts).
// ---------------------------------------------------------------------------

/** What the mocked read needs from the screen, injected so the order can be tested without one. */
export interface MockedChipReadSteps {
  /** The success haptic a real read gives as the tick shows. */
  haptic: () => void;
  /** How long the tick stays before the success panel (a real read's CAPTURED_TICK_MS). */
  wait: (ms: number) => Promise<void>;
  /** False once the step was left, so a late finish records nothing. */
  stillHere: () => boolean;
}

/**
 * Plays the mocked read and records it on the store. True when the success
 * panel should show; false when the step was left meanwhile.
 */
export async function playMockedChipRead(
  store: { getState(): { setChipSimulated(): void } },
  tickMs: number,
  steps: MockedChipReadSteps,
): Promise<boolean> {
  steps.haptic();
  await steps.wait(tickMs);
  if (!steps.stillHere()) return false;
  store.getState().setChipSimulated();
  return true;
}
