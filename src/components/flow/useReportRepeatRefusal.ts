import { useEffect, useRef } from 'react';

import type { RepeatRefusal } from '../../lib/repeat-refusal';
import { repeatRefusalError, safeReportError } from '../../services/errors';
import type { VerificationError } from '../../types/verification';

/**
 * Fire `onError` with `already_verified` / `verification_pending` ONCE, the
 * first time the run is marked as a refused repeat, whichever call learned it
 * (session start or the submission). Carries the earlier verification's id in
 * `details.verificationId` so the app can update its own state. Its own file,
 * free of React Native, so it can be tested without a renderer.
 */
export function useReportRepeatRefusal(
  refusal: RepeatRefusal | null,
  onError: ((error: VerificationError) => void) | undefined,
): void {
  const reportedRef = useRef(false);
  useEffect(() => {
    if (!refusal || reportedRef.current) return;
    reportedRef.current = true;
    safeReportError(onError, repeatRefusalError(refusal));
  }, [refusal, onError]);
}
