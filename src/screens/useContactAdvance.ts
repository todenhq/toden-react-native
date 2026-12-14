import { useCallback, useRef } from 'react';

import { useFlowState, useVerificationStore } from '../components/runtime';
import { stepAfterContactVerified } from '../lib/contact-recovery';

// ---------------------------------------------------------------------------
// Where the contact step goes once its channel is verified (or skipped):
// back to 'submitted' when it was entered from submit recovery, else on.
// Split from useContactCodeFlow (200-line rule).
// ---------------------------------------------------------------------------

export function useContactAdvance(channel: 'email' | 'phone'): { recovery: boolean; advance: () => void } {
  const store = useVerificationStore();
  const contact = useFlowState((s) => s.contact);
  // Entered via submit recovery? Captured at mount: verifying clears the flag,
  // and Continue must still route back to 'submitted' afterwards.
  const recovery = useRef((contact.expired ?? []).includes(channel)).current;
  const advance = useCallback(() => {
    const target = stepAfterContactVerified({ recovery, expired: store.getState().contact.expired ?? [], channel });
    if (target) store.getState().goToStep(target);
    else store.getState().nextStep();
  }, [store, channel, recovery]);
  return { recovery, advance };
}
