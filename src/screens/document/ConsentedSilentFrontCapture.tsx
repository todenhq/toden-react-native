import React from 'react';

import { SilentFrontCapture } from './SilentFrontCapture';
import { useSilentCaptureConsent } from './useSilentCaptureConsent';

/**
 * The review's silent front-camera frame, taken only once biometric consent
 * allows it (lib/silentCaptureConsent.ts): nothing opens while the server is
 * asked, and nothing opens when consent is required and not yet given. Keyed
 * per review visit by the caller, so each visit asks once.
 */
export function ConsentedSilentFrontCapture(): React.ReactElement | null {
  const allowed = useSilentCaptureConsent(true);
  return allowed === true ? <SilentFrontCapture /> : null;
}
