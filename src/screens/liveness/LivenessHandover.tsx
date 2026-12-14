import React, { useEffect, useRef } from 'react';

import { useVerificationConfig } from '../../components/runtime';
import { useCheckPassedHold } from '../../components/useCheckPassedHold';
import { useText } from '../../i18n/useText';
import { configScope } from '../../lib/scope';
import { describeWaiting } from '../../lib/result-copy';
import { waitsForResult } from '../../config/biometricOptions';
import { biometricCopyFor } from '../../lib/biometric-copy';
import { SubmittedWaiting } from '../SubmittedWaiting';

// ─── Handing over without the review ────────────────────────────────────────
//
// On the biometric scopes the selfie review (Retake / Continue) is OFF by
// default (config/biometricOptions.ts): a re-authentication is a few-second
// check and a review screen is a stop in the middle of it. The step hands
// over the moment the ring has closed, WITHOUT waiting for the upload: the
// upload keeps running and reports to the store, and the submitted step waits
// on that record (lib/selfie-upload-wait.ts). So the person sees one loading
// screen from the shutter to the verdict, not one per step. The view below
// exists for the single render between "ready" and the step change, and it
// is the same screen the submitted step shows, so nothing visibly changes.
// An upload that fails BEFORE the ring closes still gets the review, whose
// Try Again is the recovery.

/**
 * Advance exactly once, the first render on which `ready` holds. With
 * `holdPassed` (a fresh selfie whose check just passed), "Checking your
 * selfie" shows its tick for the hold first (lib/check-passed-hold.ts).
 * Returns whether the tick is showing.
 */
export function useSelfieAutoAdvance(opts: {
  enabled: boolean;
  ready: boolean;
  onAdvance: () => void;
  holdPassed?: boolean;
}): boolean {
  const advanced = useRef(false);
  const { enabled, ready, onAdvance, holdPassed = false } = opts;
  // The hold calls the newest handler, not the one from the render it began on.
  const latestAdvance = useRef(onAdvance);
  latestAdvance.current = onAdvance;
  const { passed, pass } = useCheckPassedHold();
  useEffect(() => {
    if (!enabled || !ready || advanced.current) return;
    advanced.current = true;
    if (holdPassed) pass(() => latestAdvance.current());
    else onAdvance();
  }, [enabled, ready, onAdvance, holdPassed, pass]);
  return passed;
}

export function LivenessHandover(): React.ReactElement {
  const config = useVerificationConfig();
  const t = useText();
  const copy = describeWaiting(
    {
      scope: configScope(config),
      waitsForResult: waitsForResult(config),
      override: biometricCopyFor(config).waiting,
    },
    t,
  );
  return <SubmittedWaiting title={copy.title} description={copy.description} />;
}
