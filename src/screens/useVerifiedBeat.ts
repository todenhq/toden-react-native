import { useEffect, useRef, useState } from 'react';

import { VERIFIED_BEAT_MS } from '../lib/contact-code-screen';

// ---------------------------------------------------------------------------
// The confirmed beat of the contact step (user request 2026-12-13): a correct
// code shows the drawn check and "Number confirmed" (or "Email confirmed")
// for VERIFIED_BEAT_MS (screens/ContactVerifiedBeat.tsx, which also plays the
// success haptic), then the flow moves on. The
// wait is cleared if the step leaves first, so nothing advances from a screen
// that is gone. A second start while one is running changes nothing.
// ---------------------------------------------------------------------------

export function useVerifiedBeat(advance: () => void): { justVerified: boolean; start: () => void } {
  const [justVerified, setJustVerified] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    },
    [],
  );
  const start = (): void => {
    if (timer.current) return;
    setJustVerified(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      advance();
    }, VERIFIED_BEAT_MS);
  };
  return { justVerified, start };
}
