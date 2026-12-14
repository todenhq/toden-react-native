import { useEffect, useRef } from 'react';

import { waitPhrase } from '../lib/contact-rate-limit';
import type { EngineView } from '../lib/contact-engine-view';
import type { TextFn } from '../i18n/types';

// ---------------------------------------------------------------------------
// A send limit's known wait on the step (mirrors the web SDK's hook of the
// same name and Flutter's ContactSendWait).
//
// Core named how long until this number can have another code (429 with
// `retryAfterSeconds` or `Retry-After`, lib/contact-rate-limit.ts). Until then
// Send, "Send a new code" and both WhatsApp choice buttons wait, and the alert
// counts down. The wait is for the number it was refused for: a different
// number is not held. When the wait is over the alert goes and the buttons
// are back.
// ---------------------------------------------------------------------------

export interface SendWait {
  /** Send-type actions wait: a known wait for the number on screen is still running. */
  held: boolean;
  /** The live words while held, or null. */
  liveText: string | null;
  /** Before a send: the number it is for. */
  sending(destination: string): void;
}

export function useSendWait(view: EngineView, destination: string, clearAlert: () => void, t: TextFn): SendWait {
  const sentTo = useRef<string | null>(null);
  const seconds = view.errorWaitSeconds;
  const held = seconds !== null && sentTo.current === destination;
  const wasHeld = useRef(false);
  useEffect(() => {
    // The wait ran out, or the person changed the number: its alert goes.
    if (wasHeld.current && !held) clearAlert();
    wasHeld.current = held;
  });
  return {
    held,
    liveText: held && seconds !== null && view.errorKey ? t(view.errorKey, { count: waitPhrase(seconds).count }) : null,
    sending(next: string) {
      sentTo.current = next;
    },
  };
}
