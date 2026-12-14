import { useCallback, useEffect, useRef, useState } from 'react';

import { afterCheckPassedHold } from '../lib/check-passed-hold';

export interface CheckPassedHold {
  /** True while the tick is on screen. */
  passed: boolean;
  /** Shows the tick, then runs `next` after the hold (lib/check-passed-hold.ts). */
  pass: (next: () => void) => void;
}

/** The checking screens' tick and hold; see lib/check-passed-hold.ts. */
export function useCheckPassedHold(): CheckPassedHold {
  const [passed, setPassed] = useState(false);
  const cancelRef = useRef<(() => void) | null>(null);
  // A step that goes away in the middle of the hold does not move on.
  useEffect(() => () => cancelRef.current?.(), []);
  const pass = useCallback((next: () => void) => {
    cancelRef.current?.();
    setPassed(true);
    cancelRef.current = afterCheckPassedHold(() => {
      cancelRef.current = null;
      setPassed(false);
      next();
    });
  }, []);
  return { passed, pass };
}
