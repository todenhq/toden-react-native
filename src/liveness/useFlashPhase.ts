import { useCallback, useRef } from 'react';

import type { FlashResult } from './flashDetector';
import type { LivenessMode } from './types';
import type { LivenessUiState } from './useLiveness';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

// ---------------------------------------------------------------------------
// The flash phase's own state.
//
// Split out of useLiveness (200-line rule). Everything here is a REF rather
// than state on purpose: the pending check is read from inside the challenge
// transition, and a stale closure there would either skip the flash entirely or
// run it twice.
// ---------------------------------------------------------------------------

export interface FlashPhase {
  /** Whether the flash sequence still has to run. */
  pending: () => boolean;
  /** Called by the screen once the sequence finishes. */
  complete: (result: FlashResult) => void;
  /** Record the result as final WITHOUT leaving the flash phase (the gesture fallback). */
  settle: (result: FlashResult) => void;
  /** The verdict, once run. */
  result: () => FlashResult | null;
  /** Face discontinuities seen this session. */
  glitches: () => number;
  recordGlitch: () => void;
  /** Clears everything for a retry — including the colour sequence. */
  reset: () => void;
}

export function useFlashPhase(
  mode: LivenessMode | undefined,
  setState: (updater: (s: LivenessUiState) => LivenessUiState) => void,
  /** The workflow's copy in the flow's language, read when the flash ends (English without one). */
  tRef?: { readonly current: TextFn | undefined },
): FlashPhase {
  const doneRef = useRef(false);
  const resultRef = useRef<FlashResult | null>(null);
  const glitchesRef = useRef(0);

  const pending = useCallback(
    () => (mode === 'flash' || mode === 'both') && !doneRef.current,
    [mode],
  );

  /**
   * The result rides into the submission as the claim the server audits. What
   * the step DOES with it (pass, retry, fall back to gestures, fail) is decided
   * by useLiveness through flashOutcome.ts before this is called.
   */
  const complete = useCallback(
    (result: FlashResult) => {
      doneRef.current = true;
      resultRef.current = result;
      setState((s) =>
        s.phase === 'flash'
          ? { ...s, phase: 'capturing', instruction: (tRef?.current ?? defaultText)('presence.capture.holdStill') }
          : s,
      );
    },
    [setState, tRef],
  );

  const settle = useCallback((result: FlashResult) => {
    doneRef.current = true;
    resultRef.current = result;
  }, []);

  const reset = useCallback(() => {
    // A retry runs the whole check again, INCLUDING a fresh colour sequence —
    // reusing the previous one would hand an attacker the answer.
    doneRef.current = false;
    resultRef.current = null;
    glitchesRef.current = 0;
  }, []);

  return {
    pending,
    complete,
    settle,
    result: () => resultRef.current,
    glitches: () => glitchesRef.current,
    recordGlitch: () => {
      glitchesRef.current += 1;
    },
    reset,
  };
}
