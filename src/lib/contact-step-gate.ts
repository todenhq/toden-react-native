// ─── The contact step's requests, one tap at a time ──────────────────────────
//
// The step's `busy` is React state, so in the render right after a tap it is
// still false: two fast taps on "Send a new code", or the other-channel link
// tapped while a resend is out, each posted /contact/send (review M5-SEC-02).
// The gate counts the step's requests in a closure, read synchronously:
// `tap()` refuses while the step or the engine (a resend in flight or waiting
// on its retry) has one out, BEFORE anything changes, so a refused tap leaves
// the first one's busy state alone. `check()` is a code check: it may run
// while the engine resends (round 3 decision 3), and only a send or another
// check holds it back. `run()` is for work that must go: the engine's own
// fallback or fresh send, which the driver already held behind any check.
// Pure; jest drives it.

export interface StepGate {
  /** The step has a send or check out. */
  busy(): boolean;
  /** A person's tap: does nothing while a request is out. */
  tap(work: () => Promise<void>): Promise<void>;
  /** A code check: runs beside a resend, refused only while a send or check is out. */
  check(work: () => Promise<void>): Promise<void>;
  /** Work that must run (the engine asked for it): counted, never refused. */
  run(work: () => Promise<void>): Promise<void>;
}

export function createStepGate(deps: { onBusy: (busy: boolean) => void; engineBusy: () => boolean }): StepGate {
  let out = 0;

  async function run(work: () => Promise<void>): Promise<void> {
    out += 1;
    deps.onBusy(true);
    try {
      await work();
    } finally {
      out -= 1;
      deps.onBusy(out > 0);
    }
  }

  return {
    busy: () => out > 0,
    run,
    tap: (work) => (out > 0 || deps.engineBusy() ? Promise.resolve() : run(work)),
    check: (work) => (out > 0 ? Promise.resolve() : run(work)),
  };
}
