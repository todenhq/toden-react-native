import { useEffect } from 'react';

import { setEngineHeading } from '../lib/step-heading';

/**
 * Only the contact step in engine mode turns the sheet's title into a
 * header-role node (the focus fallback); the step leaving, or the engine
 * being off, draws it as 4.5.0 did (round 6, decision 1).
 */
export function useEngineHeading(engineMode: boolean): void {
  useEffect(() => {
    setEngineHeading(engineMode);
    return () => setEngineHeading(false);
  }, [engineMode]);
}
