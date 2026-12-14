import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { chosenDocumentName } from '../config/idTypes';

import { spacing } from '../config/theme';
import { useFlowState, useVerificationConfig, useVerificationStore, useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { UiPulseLoader } from '../components/UiPulseLoader';
import { Icon } from '../components/Icon';
import { cancelChipRead, nfcUnavailableReason, readPassportChip, type EmrtdReadResult } from '../emrtd';
import { fromBase64 } from '../emrtd/bytes';
import { useNfcAvailability } from './nfc/useNfcAvailability';
import { nfcFailureDetail, readErrorMessage } from './nfc/readErrorMessage';
import { recordJourneyEvent } from '../lib/step-log';
import { successHaptic } from '../services/haptics';
import { CAPTURED_TICK_MS } from '../components/viewfinder/CapturedTick';
import { NfcSuccessPanel } from './nfc/NfcSuccessPanel';
import { NfcMrzPrompt } from './nfc/NfcMrzPrompt';
import { NfcReadBody } from './nfc/NfcReadBody';
import { NfcIntro } from './nfc/NfcIntro';
import { isPassportId } from '../lib/nfcIntro';
import { NfcReadActions } from './nfc/NfcReadActions';
import type { NfcReadStage } from '../emrtd';
import type { MrzScan } from '../mrz/parse';
import { useText } from '../i18n/useText';
import { useFlowLanguage } from '../i18n/useFlowLanguage';
import { chipReadMocked } from '../lib/testResult';
import { MockedChipRead } from './nfc/MockedChipRead';

// ---------------------------------------------------------------------------
// Reading the passport's chip.
//
// The chip holds the same biodata as the printed page, but SIGNED by the
// issuing government — which is what makes it worth reading. The MRZ scanned
// from the photo page is the key that unlocks it: possession of the document is
// the access control.
//
// Everything here is BEST-EFFORT. A phone without NFC, a chip that will not
// read, a user who gives up — all of them continue the flow. Absence of a chip
// read is not evidence of anything; the document checks that already ran still
// stand, and the server treats a missing chip as a missing signal rather than a
// failure. The ONE exception lives on the server: a chip that positively fails
// its cryptographic checks fails the verification, because that is proof of
// tampering rather than absence of proof.
// ---------------------------------------------------------------------------

type Phase = 'idle' | 'reading' | 'done' | 'failed';

// Attempt-first skip: the escape hatch is EARNED, never ambient. It appears
// after the first failed read — or after this long on the step, which covers
// the reads that never fail but never end either (Android reader mode sits
// listening for a tag the user can't position) and an MRZ hunt that won't lock
// on. Showing it on arrival invites "don't feel like it" exits from users
// whose chip would have read fine; hiding it forever traps the ones whose chip
// never will. Once revealed it stays.
const SKIP_REVEAL_MS = 15_000;

/**
 * The chip step. Where the read is mocked (Sandbox, or Development with a test
 * result picked; lib/testResult.ts chipReadMocked) it plays a successful read
 * without touching the reader (nfc/MockedChipRead.tsx); everywhere else it
 * reads the chip for real, exactly as before.
 */
export function NfcStep(): React.ReactElement {
  const mocked = useFlowState((s) => chipReadMocked(s.serverConfig, s.testOutcome));
  return mocked ? <MockedChipRead /> : <ChipReadStep />;
}

function ChipReadStep(): React.ReactElement {
  const config = useVerificationConfig();
  const store = useVerificationStore();
  const { colors } = useTheme();
  const t = useText();
  const english = useFlowLanguage().code === 'en';
  const mrz = useFlowState((s) => s.mrzScan);
  const idKey = useFlowState((s) => s.selectedIdType);
  // The explanation comes first: nothing is read, and no camera opens, until
  // the person has seen how to hold the document and pressed Continue.
  const [introDone, setIntroDone] = useState(false);

  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  // Dev builds also show WHERE the read died and the raw platform error — the
  // friendly message deliberately hides both, which made field reports
  // ("the connection dropped") impossible to tell apart: a session that never
  // opened, a BAC refusal at first contact, and a mid-transfer drop all
  // rendered identically.
  const [result, setResult] = useState<EmrtdReadResult | null>(null);
  const [stage, setStage] = useState<NfcReadStage>('waiting');
  const stageRef = useRef<NfcReadStage>('waiting');
  const liveRef = useRef(true);
  // Tracked separately from `phase` because the cleanup below runs after the
  // last render and would otherwise close over a stale value.
  const readingRef = useRef(false);
  useEffect(() => () => {
    liveRef.current = false;
    // Leaving this step must close the session UNCONDITIONALLY. Opening one
    // BLOCKS until a document is presented — up to a minute on Android — so a
    // user who backs out during that wait would otherwise strand reader mode
    // on an activity the flow has left, and hold iOS's system sheet over the
    // next screen. It used to be gated on `readingRef`, which is cleared in
    // the read's `finally` — so after a FAILED read, leaving performed no
    // cleanup at all and reader mode outlived the screen for the rest of the
    // process. cancelChipRead is idempotent; calling it with nothing open is
    // free.
    void cancelChipRead();
  }, []);

  // Settled, not sampled: a false on the first render can just mean the native
  // module has not landed yet, and acting on it deletes this step entirely.
  const availability = useNfcAvailability();
  const advance = useCallback(() => store.getState().nextStep(), [store]);

  // Attempt-first skip reveal (see SKIP_REVEAL_MS above). A failed read also
  // reveals it immediately, in the read's catch.
  const allowSkip = config.nfc?.allowSkip === true;
  const [skipRevealed, setSkipRevealed] = useState(false);
  useEffect(() => {
    if (!allowSkip || skipRevealed || !introDone) return;
    const timer = setTimeout(() => setSkipRevealed(true), SKIP_REVEAL_MS);
    return () => clearTimeout(timer);
  }, [allowSkip, skipRevealed, introDone]);

  useEffect(() => {
    // NOTHING auto-skips this step any more.
    //
    // `readingAvailable` was the gate, and it has been wrong every time we could
    // check it against reality — reporting unsupported on a phone that had read
    // chips minutes earlier, across app restarts, a foreground transition and a
    // reinstall. Two plausible causes (the Nitro registry not yet populated,
    // then iOS answering mid-foreground-transition) each explained one
    // occurrence and not the next, so the real one is still unidentified.
    //
    // Gating on a signal we cannot trust is worse than not gating at all, and
    // the costs are wildly asymmetric: a wrong skip silently removes a
    // verification factor and tells nobody, while a wrong render costs one tap
    // on a device with no NFC — where the user still has the skip affordance and
    // the back button.
    //
    // So the step renders regardless and the READ decides. If NFC genuinely is
    // unavailable, iOS says so when the session opens: an honest answer, and a
    // far better diagnostic than a screen that never appeared.
    if (__DEV__ && availability === 'unsupported') {
      console.log('[myaza] NFC reported unavailable, showing the step anyway:', nfcUnavailableReason() ?? 'unknown');
    }
  }, [availability]);

  // A read that has been superseded (a newer read started, or the step was
  // left) still settles eventually — the retry loop sleeps between attempts —
  // and its late rejection must not clobber the state of whatever replaced it.
  const readSeqRef = useRef(0);
  const read = useCallback(async () => {
    if (!mrz) return;
    const seq = ++readSeqRef.current;
    setPhase('reading');
    setError(null);
    setStage('waiting');
    stageRef.current = 'waiting';
    readingRef.current = true;
    try {
      // The anti-clone challenge, asked for BEFORE the read so the whole thing
      // happens in one session on the document. Best-effort by design: the
      // server may not answer, and a chip read without a challenge is exactly
      // the read this SDK did before Active Authentication existed. It must
      // never be the reason a passport cannot be scanned.
      const aaChallenge = await store
        .getState()
        .api.nfcChallenge()
        .then((res) => ({ id: res.challengeId, bytes: fromBase64(res.challenge) }))
        .catch(() => undefined);
      if (!liveRef.current || seq !== readSeqRef.current) return;

      const result = await readPassportChip(
        {
          documentNumber: mrz.documentNumber,
          dateOfBirth: toMrzDate(mrz.dateOfBirth),
          dateOfExpiry: toMrzDate(mrz.dateOfExpiry),
        },
        {
          ...(aaChallenge ? { aaChallenge } : {}),
          // The iOS sheet names the document in hand (emrtd/stages.ts).
          document: isPassportId(idKey) ? 'passport' : 'card',
          t,
          // In English the sheet's last line stays the read's own reason; in
          // another language that reason is protocol English, so the sheet
          // ends on the in-app sentence instead, translated.
          ...(english ? {} : { failureMessage: (err: unknown) => readErrorMessage(err, stageRef.current, t) }),
          onStage: (s) => {
            if (!liveRef.current || seq !== readSeqRef.current) return;
            stageRef.current = s;
            setStage(s);
          },
        },
      );
      if (!liveRef.current || seq !== readSeqRef.current) return;
      // Which access protocol opened the session, and why. PACE is new here and
      // reads over BAC by default, so this line is what distinguishes "the chip
      // never offered PACE" from "our PACE was attempted and failed" while it
      // is being proven against real documents. Dev builds only — it is
      // diagnostics, never user-facing.
      if (__DEV__) {
        console.log(
          `[kyc.nfc] session opened over ${result.chipAuth}` +
            (result.paceOutcome ? ` (pace: ${result.paceOutcome}` : '') +
            (result.paceDetail ? ` — ${result.paceDetail})` : result.paceOutcome ? ')' : ''),
        );
      }
      store.getState().setChipData(result);
      // The ring closes and the tick shows for a moment (nfc/NfcReadRing.tsx)
      // before the success panel, as a captured document side does.
      stageRef.current = 'done';
      setStage('done');
      // A chip read has no shutter, no sound, nothing physical: the haptic is
      // what makes it land, with the tick. Hardware without one does nothing.
      successHaptic();
      await new Promise((resolve) => setTimeout(resolve, CAPTURED_TICK_MS));
      if (!liveRef.current || seq !== readSeqRef.current) return;
      setResult(result);
      setPhase('done');
    } catch (err) {
      if (!liveRef.current || seq !== readSeqRef.current) return;
      const failure = nfcFailureDetail(err);
      if (failure) recordJourneyEvent('nfc_failed', failure);
      setPhase('failed');
      // A real attempt just failed — the skip is earned now, no need to make
      // the user wait out the reveal timer on top of a failure.
      setSkipRevealed(true);
      // Never the platform's own string — see readErrorMessage. The stage
      // disambiguates a reader that never started from a chip that dropped.
      setError(readErrorMessage(err, stageRef.current, t));
      // Console ONLY — a stack trace on a KYC screen reads as a crash to the
      // person holding the passport, and dev builds are exactly where real
      // documents get tested. The friendly message above is the UI.
      if (__DEV__) {
        const raw = err instanceof Error ? err.message : String(err ?? '');
        console.warn(`[kyc.nfc] read died at '${stageRef.current}' — ${raw}`);
      }
    } finally {
      if (seq === readSeqRef.current) readingRef.current = false;
    }
  }, [mrz, store, advance, idKey, t, english]);

  // Start the read as soon as the intro's Continue is pressed.
  //
  // It used to start on arrival, on the reasoning that a button first answers
  // no question. It does answer one: where the chip is. Most people have never
  // had a phone read a passport and do not know the chip is in the cover, so
  // the intro (nfc/NfcIntro.tsx) says how to hold it, and Continue is the
  // moment they are ready. Flutter does the same.
  //
  // Once per arrival: `startedRef` is cleared only when the step is left, so a
  // failure shows its own Try again rather than being restarted underneath the
  // user.
  const startedRef = useRef(false);
  useEffect(() => {
    // Attempt the read on any settled verdict, not only a positive one — the
    // availability check is no longer trusted to veto (see above). `checking`
    // still waits, so a session is never opened before the module has resolved.
    if (!introDone || availability === 'checking' || !mrz) return;
    if (startedRef.current) return;
    startedRef.current = true;
    void read();
  }, [introDone, availability, mrz, read]);

  // The success panel lives in its own file (200-line rule) — it is the only
  // part of this step with real layout.
  if (phase === 'done' && result) {
    return (
      <NfcSuccessPanel
        documentName={chosenDocumentName(idKey, t)}
        result={result}
        mrz={mrz}
        onContinue={advance}
        onRescan={() => {
          // Straight back into a read — there is no idle "Scan chip" button any
          // more (the step reads on arrival, like Flutter), so parking on idle
          // would dead-end.
          setResult(null);
          void read();
        }}
      />
    );
  }

  if (!introDone) {
    return (
      <NfcIntro passport={isPassportId(idKey)} needsCode={!mrz} onContinue={() => setIntroDone(true)} />
    );
  }

  // The live MRZ scan lives in its own file (200-line rule).
  if (!mrz) {
    return (
      <NfcMrzPrompt
        onScanned={(scan) => store.getState().setMrzScan(scan)}
        onSkip={allowSkip && skipRevealed ? advance : null}
      />
    );
  }

  return (
    <View style={{ alignItems: 'center' }}>
      <NfcReadBody reading={phase === 'reading'} stage={stage} scan={mrz} />

      {error ? (
        <>
          <View style={{ height: spacing.md }} />
          <UiText variant="bodySmall" color={colors.error} style={{ textAlign: 'center' }}>
            {error}
          </UiText>
        </>
      ) : null}

      <View style={{ height: spacing.lg }} />
      <NfcReadActions
        phase={phase}
        stage={stage}
        showSkip={allowSkip && skipRevealed}
        onRetry={() => void read()}
        onSkip={advance}
      />
    </View>
  );
}

/**
 * ISO date (YYYY-MM-DD) → the MRZ's YYMMDD.
 *
 * The BAC key is computed over the MRZ form, so this has to be the two-digit
 * year the document actually prints — not the four-digit one the rest of the
 * SDK passes around.
 */
function toMrzDate(iso: string): string {
  return iso.slice(2, 4) + iso.slice(5, 7) + iso.slice(8, 10);
}
