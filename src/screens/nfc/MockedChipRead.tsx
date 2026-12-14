import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { spacing } from '../../config/theme';
import { chosenDocumentName } from '../../config/idTypes';
import { useFlowState, useVerificationStore } from '../../components/runtime';
import { CAPTURED_TICK_MS } from '../../components/viewfinder/CapturedTick';
import { successHaptic } from '../../services/haptics';
import { useText } from '../../i18n/useText';
import { isPassportId } from '../../lib/nfcIntro';
import { playMockedChipRead } from '../../lib/mockedChipRead';
import { NfcIntro } from './NfcIntro';
import { NfcReadRing } from './NfcReadRing';
import { NfcSuccessPanel } from './NfcSuccessPanel';

type Phase = 'intro' | 'reading' | 'done';

/**
 * The chip step where the read is mocked (Sandbox, or Development with a test
 * result picked; lib/mockedChipRead.ts). The usual intro with the photo page
 * already ticked, then the full ring and its tick, then the success panel,
 * whose Continue moves on as after a real read. No reader, no NFC permission,
 * no challenge: deliberately nothing from emrtd is imported here.
 */
export function MockedChipRead(): React.ReactElement {
  const store = useVerificationStore();
  const t = useText();
  const mrz = useFlowState((s) => s.mrzScan);
  const idKey = useFlowState((s) => s.selectedIdType);
  const [phase, setPhase] = useState<Phase>('intro');
  const liveRef = useRef(true);
  useEffect(() => () => {
    liveRef.current = false;
  }, []);

  const play = useCallback(async () => {
    setPhase('reading');
    const shown = await playMockedChipRead(store, CAPTURED_TICK_MS, {
      haptic: successHaptic,
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      stillHere: () => liveRef.current,
    });
    if (shown) setPhase('done');
  }, [store]);

  if (phase === 'intro') {
    return <NfcIntro passport={isPassportId(idKey)} needsCode={false} onContinue={() => void play()} />;
  }
  if (phase === 'reading') {
    return (
      <View style={{ alignItems: 'center' }}>
        <View style={{ height: spacing.lg }} />
        <NfcReadRing stage="done" />
      </View>
    );
  }
  return (
    <NfcSuccessPanel
      documentName={chosenDocumentName(idKey, t)}
      result={null}
      mrz={mrz}
      onContinue={() => store.getState().nextStep()}
      onRescan={() => undefined}
    />
  );
}
