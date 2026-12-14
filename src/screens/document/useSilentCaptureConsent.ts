import { useEffect, useState } from 'react';

import { useFlowState, useVerificationStore } from '../../components/runtime';
import { hasAgreedInFlow } from '../../lib/biometricConsentFlow';
import { consentAllowsSilentCapture } from '../../lib/silentCaptureConsent';

/**
 * Whether biometric consent allows the review's silent front-camera frame
 * (lib/silentCaptureConsent.ts): null while the server is asked, then true or
 * false. Asks only while `wanted` (the frame would otherwise be taken), once
 * per review visit: give the review's key to the caller's component.
 */
export function useSilentCaptureConsent(wanted: boolean): boolean | null {
  const store = useVerificationStore();
  const api = useFlowState((s) => s.api);
  const sessionId = useFlowState((s) => s.sessionId);
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    if (!wanted) return;
    let live = true;
    void consentAllowsSilentCapture(
      { ...(sessionId ? { sessionId } : {}), step: 'selfie' },
      { check: (body, signal) => api.biometricConsentCheck(body, signal), agreedInFlow: hasAgreedInFlow(store, sessionId) },
    ).then((ok) => {
      if (live) setAllowed(ok);
    });
    return () => {
      live = false;
    };
  }, [wanted, api, sessionId, store]);

  return wanted ? allowed : null;
}
