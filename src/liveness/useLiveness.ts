// ---------------------------------------------------------------------------
// useLiveness — the liveness state machine, as a React hook.
//
// RN mirror of the Flutter SDK's LivenessNotifier (liveness_provider.dart). It
// consumes per-frame `LivenessFaceData` (pushed in from the VisionCamera frame
// processor via runOnJS) and drives the phase machine:
//
//   loading → positioning → challenge → challenge_passed → capturing → complete
//                                 └────────────────────────▶ failed (timeout|face_lost)
//
// All gesture thresholds + guards come from the pure helpers
// (gestureDetector.ts / challengeManager.ts) and match Flutter's native-signal
// values — NOT the web SDK's landmark math. Guards mirrored 1:1 from Flutter:
//   • single-face enforcement (pause on faceCount > 1)
//   • face positioning (too far <0.2 / too close >0.7 of frame)
//   • lighting gate (challenges won't start while lighting is poor)
//   • per-challenge timeout, inter-challenge cooldown, wrong-gesture flash
//
// The hook is detector-agnostic: it just receives face data. The camera/frame-
// processor lives in LivenessStep; auto-capture + upload are owned there too.
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  CHALLENGE_POOL, challengeInstruction, placeFaceInstruction,
  DEFAULT_LIVENESS_CONFIG,
  FACE_TOO_CLOSE_RATIO,
  FACE_TOO_FAR_RATIO,
  isDirectionChallenge,
  type LivenessChallenge,
  type LivenessConfig,
  type LivenessFaceData,
  type LivenessFailureReason,
  type LivenessPhase,
} from './types';
import {
  detectBlink,
  detectNod,
  detectSmile,
  detectTurn,
  eyeAverageOpenProbability,
  pushHistory,
} from './gestureDetector';
import {
  ChallengeTracker,
  livenessPrompts,
  modeRunsGestures,
  pickChallenges,
  pickFallbackGestures,
  planChallenges,
  planRequestFor,
} from './challengeManager';
import { DirectionPlanner } from './directionPlan';
import { directionSidesOf, DirectionWatch } from './directions';
import { READY_PAUSE_MS, readyPauseStep } from './readyPause';
import { defaultText } from '../i18n/translate';
import { faceWindowGuidance, type FaceWindow } from '../lib/faceWindow';
import { HoldTimer, faceCentred } from './holdDetector';
import { FlashReadyGate } from './flashReadyGate';
import { FaceContinuityGuard } from './faceContinuity';
import { recordingStart } from './flashTimeline';
import { PromptTimeline } from './promptTimeline';
import { ResponseWatch } from './responseWatch';
import type { FlashResult } from './flashDetector';
import { useFlashPhase } from './useFlashPhase';
import { flashOutcome, flashUnmeasurable } from './flashOutcome';
import { Platform } from 'react-native';
import { SelfieCandidates, type SelfieShot } from '../lib/selfie-candidates';
import { SelfieCaptureGate } from '../lib/selfie-capture-gate';
import type { StillFace } from '../lib/selfie-pick';
import { captureGuidanceText, facePlaced } from './captureGuidance';
import { ChallengeCountdown, questionResume } from './questionPause';
import { colourHoldsStart, type ColourState } from './cameraColour';

// State shape, options and guidance live in ./livenessState, re-exported here.
export {
  positionGuidanceText,
  lightingGuidanceText,
  type PositionGuidance,
  type DirectionSides,
  type LightingGuidance,
  type LivenessUiState,
  type SelfieChoice,
  type UseLivenessOptions,
  type UseLivenessReturn,
} from './livenessState';
import { leaveSpeaker, LivenessSpeaker } from './speech';
import {
  INTEGRITY_FAILED_PATCH,
  CHALLENGE_PASSED_MS,
  POSITION_TOO_FAR,
  POSITION_TOO_CLOSE,
  isSettled,
  isTerminal,
  positionGuidanceText,
  lightingSpokenText,
  type LightingGuidance,
  type PositionGuidance,
  type LivenessUiState,
  type UseLivenessOptions,
  type UseLivenessReturn,
} from './livenessState';
import type { TextFn } from '../i18n/types';

/** One of the machine's lines in the workflow's copy and the flow's language (the English without a `t`). */
function lineIn(tRef: { readonly current: TextFn | undefined }, key: string): string {
  return (tRef.current ?? defaultText)(key);
}

export function useLiveness(opts: UseLivenessOptions = {}): UseLivenessReturn {
  const { config, voiceGuidance, voiceServer, voicePerson, recordsAudio = false, announce = true, paused = false } = opts;
  // Read when the voice is prepared: who it is for does not change during the step.
  const voicePersonRef = useRef(voicePerson);
  voicePersonRef.current = voicePerson;
  // The capture callbacks are read through a ref: they fire from frame
  // handlers created long before the screen's latest render.
  const callbacksRef = useRef(opts);
  callbacksRef.current = opts;
  const tRef = useRef(opts.t);
  tRef.current = opts.t;

  // Resolve the challenge set once per session (and on reset).
  const trackerRef = useRef<ChallengeTracker | null>(null);
  // Read by the plan's answer, which lands after the render that asked.
  const configRef = useRef(config);
  configRef.current = config;
  const mountedRef = useRef(true);
  // Core's head directions for the current attempt (liveness/directionPlan.ts).
  const plannerRef = useRef(new DirectionPlanner());
  // When the face first held in place: the ready pause runs from here
  // (liveness/readyPause.ts). Null while it is not in place.
  const readyAtRef = useRef<number | null>(null);
  // The person's pitch at rest, taken as the first gesture is asked for:
  // looking up and down are measured from it (liveness/directions.ts).
  const restPitchRef = useRef(0);
  // The head direction being asked for, frame by frame.
  const directionWatchRef = useRef(new DirectionWatch());
  const [wrongWayCount, setWrongWayCount] = useState(0);

  // Tracks that the face performing the challenges is the face still in frame.
  // Liveness without it proves a live human was present, not WHICH human.
  const continuityRef = useRef<FaceContinuityGuard>(new FaceContinuityGuard());
  // When each prompt appeared and passed, for the claim (promptTimeline.ts).
  const promptsRef = useRef(new PromptTimeline());
  // When the person last did anything with their face (Date.now(), 0 for
  // never). Read by the gesture narrator, which comes back to show a gesture
  // only to someone who has stopped responding. A REF: the frame loop updates
  // it on every face without re-rendering the step.
  const responseWatchRef = useRef(new ResponseWatch());
  const respondedAtRef = useRef(0);
  // Flash-only has no challenges to act as a buffer, so it needs its own
  // "framed, lit and held still" gate before the screen lights up.
  const flashGateRef = useRef<FlashReadyGate | null>(null);
  // "No lighting warning" is ambiguous until the sampler has actually reported:
  // during warm-up, unknown looks identical to good.
  const lightingSampledRef = useRef(false);
  // The camera's colour holds the start (liveness/cameraColour.ts). A ref, read
  // on every face; the screen also gets `noColour` to say why.
  const colourHoldRef = useRef(false);
  // When a face was last actually seen. The capture gate needs this to refuse a
  // frame with nobody in it.
  const lastFaceSeenRef = useRef<number | null>(null);

  // Set when the session can no longer vouch for who is in frame. Recorded
  // rather than shown during `capturing`: that phase runs the capture (and, in
  // future, the flash overlay), and re-laying out the screen mid-capture is how
  // the Flutter SDK ended up displacing its preview from the flash cutout.
  const integrityBrokenRef = useRef(false);
  if (trackerRef.current === null) {
    trackerRef.current = new ChallengeTracker(pickChallenges(config));
    flashGateRef.current = modeRunsGestures(config?.mode) ? null : new FlashReadyGate();
  }
  const initialTotalCount = trackerRef.current.totalCount;

  const speakerRef = useRef<LivenessSpeaker | null>(null);
  if (speakerRef.current === null) speakerRef.current = new LivenessSpeaker(voiceGuidance, { flow: opts.spokenLanguage ?? null });
  // Read by the lighting handler, which runs outside render.
  const announceRef = useRef(announce);
  announceRef.current = announce;

  // Gesture history windows (nod pitch, avg eye-open) + per-challenge guards.
  const xHistoryRef = useRef<number[]>([]);
  const earHistoryRef = useRef<number[]>([]);
  // Passive Liveness: times the steady, centred face the hold prompt asks for.
  const holdRef = useRef<HoldTimer>(new HoldTimer());
  const processingRef = useRef(false); // true between pass and next-challenge start
  // The challenge's countdown, which "Leave verification?" stops (questionPause.ts).
  const countdownRef = useRef(new ChallengeCountdown());
  // "Leave verification?" is up (questionPause.ts): a break the continuity
  // guard saw meanwhile, a next challenge held for Keep going, and a flash
  // sequence it cut (`cut`) whose result is in and waits to run again (`rerun`).
  const pausedRef = useRef(false);
  const brokeWhilePausedRef = useRef(false);
  const nextHeldRef = useRef(false);
  const flashCutRef = useRef<{ cut: boolean; rerun: boolean }>({ cut: false, rerun: false });
  const passTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The selfie is CHOSEN, not snapped (lib/selfie-pick.ts): frames are scored
  // all through the run and the best front-on still is held; the final
  // capture's shutter waits for a frame that could be the selfie. On iPhone
  // pitch and roll are read from the run's own resting pose (SelfieAngleZero).
  const selfiesRef = useRef(new SelfieCandidates({ poseZeroFromRun: Platform.OS === 'ios' }));
  const captureGateRef = useRef(new SelfieCaptureGate());

  const [state, setState] = useState<LivenessUiState>(() => ({
    phase: 'positioning',
    instruction: placeFaceInstruction(tRef.current),
    activeChallenge: null,
    timeoutRemaining: 0,
    completedCount: 0,
    totalCount: initialTotalCount,
    positionGuidance: null,
    lightingGuidance: null,
    noColour: false,
    multipleFaces: false,
    wrongGesture: false,
    faceDetected: false,
    failureReason: null,
  }));

  // Keep a ref mirror so frame callbacks read fresh state without re-subscribing.
  const stateRef = useRef(state);
  stateRef.current = state;

  const speak = useCallback(
    (text: string) => speakerRef.current?.speak(text),
    [],
  );

  // Core picks the gestures, head directions or classic, and the flash
  // colours, one plan per attempt.
  // The SDK's own pick stands in until the plan arrives, and is replaced only
  // if the first instruction has not been given yet; the first instruction
  // waits a moment for it (positioning, below). An answer for an earlier
  // attempt is ignored.
  const askPlan = useCallback(() => {
    const cfg = configRef.current;
    const request = callbacksRef.current.requestDirectionPlan;
    const wanted = planRequestFor(cfg);
    const asking = !!wanted && !!request;
    const attempt = plannerRef.current.ask(asking, Date.now());
    if (!wanted || !request) return;
    void request(wanted)
      .catch(() => null)
      .then((plan) => {
        if (!mountedRef.current) return;
        const taken = plannerRef.current.settle(attempt, plan);
        // A flash-only plan carries colours alone: the planner keeps them for
        // the flash (flashColours below), and there are no gestures to replace.
        if (!taken || wanted.set === 'none') return;
        const tracker = new ChallengeTracker(planChallenges(taken.prompts, cfg));
        trackerRef.current = tracker;
        setState((s) => ({ ...s, totalCount: tracker.totalCount }));
      });
  }, []);

  /** The ready pause's line, in the workflow's copy. */
  const holdStillLine = useCallback(() => (tRef.current ?? defaultText)('presence.position.holdStill'), []);
  /** The face left its place (or the frame): the ready pause starts again,
   *  and the line goes back to asking for the face. */
  const leaveReadyPause = useCallback(() => {
    if (readyAtRef.current === null) return;
    readyAtRef.current = null;
    const holdStill = holdStillLine();
    setState((st) =>
      st.phase === 'positioning' && st.instruction === holdStill
        ? { ...st, instruction: placeFaceInstruction(tRef.current) }
        : st,
    );
  }, [holdStillLine]);

  // The first attempt asks once the camera is up (`announce`): the machine is
  // built behind the primer, and a plan asked for there could sit unused for
  // as long as the person reads it. Retries and restarts ask for their own.
  const firstPlanAskedRef = useRef(false);
  useEffect(() => {
    if (!announce || firstPlanAskedRef.current) return;
    firstPlanAskedRef.current = true;
    askPlan();
  }, [announce, askPlan]);

  const cancelTimer = useCallback(() => countdownRef.current.cancel(), []);

  // A start while "Leave verification?" is up does nothing: Keep going
  // starts the challenge's clock again in full (questionPause.ts).
  const startTimer = useCallback((seconds: number) => {
    countdownRef.current.start(
      seconds,
      (remaining) => setState((s) => (s.phase === 'challenge' ? { ...s, timeoutRemaining: remaining } : s)),
      () =>
        setState((s) =>
          isTerminal(s.phase)
            ? s
            : { ...s, phase: 'failed', failureReason: 'timeout', instruction: lineIn(tRef, 'presence.failed.timeout') },
        ),
    );
  }, []);

  const flash = useFlashPhase(config?.mode, setState, tRef);
  // The retry of an unmeasurable flash, and whether a flash-only check fell
  // back to gestures (flashOutcome.ts). Refs: read inside the flash callback.
  const flashRetriesRef = useRef(0);
  const [flashAttempt, setFlashAttempt] = useState(0);
  const [fellBack, setFellBack] = useState(false);

  // Speak whatever the screen is currently instructing.
  //
  // Only CHALLENGE instructions were ever spoken, so a flash-only flow — which
  // has no challenges — was silent from start to finish, and "Position your face
  // in the circle" was never spoken in any mode. The guidance is most needed
  // exactly where it was missing: a user holding a phone at arm's length during
  // a flash sequence is not reading the screen.
  //
  // Keyed on the instruction so a challenge-to-challenge change is announced
  // too; the speaker de-dupes repeats. Multi-face and lighting prompts are
  // spoken by their own handlers and take priority, so they are skipped here.
  // Nothing is said while "Leave verification?" is up; Keep going says the
  // line again (the question stopped the voice, which forgets the last line).
  useEffect(() => {
    if (!announce || paused || !state.instruction || state.multipleFaces) return;
    speak(state.instruction);
  }, [announce, paused, state.instruction, state.multipleFaces, speak]);

  // The Toden voice's clips start loading when the step opens, behind the
  // primer, so they are ready by the first prompt; until one has loaded its
  // phrase uses the device voice (speech.ts). The speaker is let go when the
  // step unmounts (below).
  useEffect(() => {
    speakerRef.current?.prepareVoice(voiceServer, voicePersonRef.current);
  }, [voiceServer]);
  // Whether the recording carries sound is settled once the step announces
  // (the microphone has been answered by then).
  useEffect(() => {
    if (announce) speakerRef.current?.setRecordsAudio(recordsAudio);
  }, [announce, recordsAudio]);
  // Whether the flash occupies a slot in the progress indicator.
  const flashIsStep = config?.mode === 'flash' || config?.mode === 'both';

  const startNextChallenge = useCallback(() => {
    const tracker = trackerRef.current!;
    const current = tracker.current;
    if (!current) {
      cancelTimer();
      // Flash runs LAST, after the gestures: by now the face is positioned and
      // steady, which is what makes the reflection readable. Starting it during
      // positioning would measure a moving target.
      if (flash.pending()) {
        setState((s) => ({
          ...s,
          phase: 'flash',
          instruction: lineIn(tRef, 'presence.challenge.flash'),
          activeChallenge: null,
          positionGuidance: null,
        }));
        return;
      }
      setState((s) => ({
        ...s,
        phase: 'capturing',
        instruction: lineIn(tRef, 'presence.capture.holdStill'),
        activeChallenge: null,
        positionGuidance: null,
      }));
      return;
    }
    xHistoryRef.current = [];
    earHistoryRef.current = [];
    holdRef.current.reset();
    directionWatchRef.current.reset();
    processingRef.current = false;
    // The directions are fixed from the first instruction on.
    plannerRef.current.start();
    promptsRef.current.shown(current.config.type, Date.now());
    const timeout = config?.timeoutPerChallenge ?? current.config.timeoutSeconds;
    setState((s) => ({
      ...s,
      phase: 'challenge',
      instruction: challengeInstruction(current.config.type, tRef.current),
      activeChallenge: current.config.type,
      timeoutRemaining: timeout,
      positionGuidance: null,
      wrongGesture: false,
    }));
    speak(challengeInstruction(current.config.type, tRef.current));
    startTimer(timeout);
  }, [cancelTimer, config, speak, startTimer]);

  const onChallengePassed = useCallback(() => {
    processingRef.current = true;
    cancelTimer();
    promptsRef.current.passed(Date.now());
    trackerRef.current!.markCurrentPassed();
    trackerRef.current!.advance();
    setState((s) => ({
      ...s,
      phase: 'challenge_passed',
      // Spoken once, by the instruction effect above.
      instruction: lineIn(tRef, 'presence.challenge.passed'),
      completedCount: s.completedCount + 1,
      timeoutRemaining: 0,
      positionGuidance: null,
      wrongGesture: false,
    }));
    passTimeoutRef.current = setTimeout(() => {
      if (stateRef.current.phase !== 'challenge_passed') return;
      // "Leave verification?" is up: the next challenge waits for Keep going.
      if (pausedRef.current) {
        nextHeldRef.current = true;
        return;
      }
      startNextChallenge();
    }, CHALLENGE_PASSED_MS);
  }, [cancelTimer, startNextChallenge]);

  // ── Flash result → pass / retry / gesture fallback / fail (flashOutcome.ts) ──
  const completeFlash = useCallback(
    (result: FlashResult) => {
      if (stateRef.current.phase !== 'flash') return;
      // A sequence "Leave verification?" cut measures nothing: it runs again
      // from the start, not as its retry, once the question is answered.
      if (flashCutRef.current.cut) {
        flashCutRef.current = { cut: false, rerun: pausedRef.current };
        if (!pausedRef.current) setFlashAttempt((a) => a + 1);
        return;
      }
      const outcome = flashOutcome(
        { passed: result.passed, inconclusive: flashUnmeasurable(result) },
        config?.mode ?? 'gestures',
        flashRetriesRef.current,
      );
      if (outcome === 'retry') {
        // Unmeasurable: ask them out of bright light, then a fresh sequence.
        flashRetriesRef.current += 1;
        const retryLine = lineIn(tRef, 'presence.flash.retry');
        setState((s) => (s.phase === 'flash' ? { ...s, instruction: retryLine } : s));
        speak(retryLine);
        passTimeoutRef.current = setTimeout(() => {
          if (stateRef.current.phase === 'flash') setFlashAttempt((a) => a + 1);
        }, 1500);
        return;
      }
      if (outcome === 'fallback_gestures') {
        // Still unmeasurable on a flash-only check: prove liveness with
        // gestures rather than pass on a flash nobody could measure.
        flash.settle(result);
        setFellBack(true);
        const tracker = trackerRef.current!;
        tracker.append(pickFallbackGestures(config ?? {}));
        setState((s) => ({ ...s, totalCount: tracker.totalCount }));
        startNextChallenge();
        return;
      }
      if (outcome === 'fail') {
        flash.settle(result);
        cancelTimer();
        setState((s) => ({
          ...s,
          phase: 'failed',
          failureReason: 'flash_failed',
          activeChallenge: null,
          positionGuidance: null,
        }));
        return;
      }
      flash.complete(result);
    },
    [cancelTimer, config, flash, speak, startNextChallenge],
  );

  // ── Position check (every frame; mirrors Flutter _checkFacePosition) ────────
  const faceWindowRef = useRef<FaceWindow | null>(null);
  const setFaceWindow = useCallback((window: FaceWindow | null) => {
    faceWindowRef.current = window;
  }, []);

  const checkPosition = useCallback((data: LivenessFaceData) => {
    const ratio = data.faceSizeRatio;
    setState((s) => {
      if (s.phase === 'challenge_passed' || isSettled(s.phase) || isTerminal(s.phase)) {
        return s;
      }
      let next: PositionGuidance | null;
      const window = faceWindowRef.current;
      if (window) {
        // Full screen: the face has to sit INSIDE the window, not merely be a
        // sensible size somewhere in the frame.
        next = faceWindowGuidance(window, {
          width: ratio,
          centreX: data.faceCenterX,
          centreY: data.faceCenterY,
          moving:
            s.phase === 'challenge' &&
            (s.activeChallenge === 'turn' || s.activeChallenge === 'nod' || isDirectionChallenge(s.activeChallenge)),
        });
      } else if (ratio < FACE_TOO_FAR_RATIO) next = POSITION_TOO_FAR;
      else if (ratio > FACE_TOO_CLOSE_RATIO) next = POSITION_TOO_CLOSE;
      else next = null;
      return next === s.positionGuidance ? s : { ...s, positionGuidance: next };
    });
  }, []);

  // ── The final capture's shutter (lib/selfie-capture-gate.ts) ───────────────
  // A frame counts only if it could be the selfie; short of that the
  // instruction says what to fix. The continuity guard has already run on it.
  const onCaptureFrame = useCallback((data: LivenessFaceData) => {
    const s = stateRef.current;
    if (s.multipleFaces) {
      captureGateRef.current.miss();
      return;
    }
    const placed = facePlaced(data, faceWindowRef.current);
    const decision = captureGateRef.current.frame({
      verdict: selfiesRef.current.latest,
      placed,
      hasBest: selfiesRef.current.best != null,
      now: Date.now(),
    });
    if (decision.fire !== null) {
      const best = selfiesRef.current.best;
      callbacksRef.current.onReadyToCapture?.(
        decision.fire === 'best' && best ? { source: 'best', selfie: best } : { source: 'live', face: data },
      );
      return;
    }
    const text = captureGuidanceText(decision.guidance, data, faceWindowRef.current, tRef.current);
    if (text && text !== s.instruction) setState((st) => (st.phase === 'capturing' ? { ...st, instruction: text } : st));
  }, []);

  /**
   * Start again from positioning with a fresh challenge set, and a fresh plan
   * for it: a face back after a gap, or a break seen while "Leave
   * verification?" was up. Nothing earned crosses the break. Not a failure.
   */
  const restartRun = useCallback(() => {
    cancelTimer();
    trackerRef.current = new ChallengeTracker(pickChallenges(config));
    askPlan();
    readyAtRef.current = null;
    responseWatchRef.current.reset();
    captureGateRef.current.reset();
    // The returning face has to earn the hold again — otherwise a face that
    // left and came back would flash immediately on a gate that is still
    // holding the departed face's dwell.
    flashGateRef.current?.reset();
    xHistoryRef.current = [];
    earHistoryRef.current = [];
    holdRef.current.reset();
    directionWatchRef.current.reset();
    processingRef.current = false;
    integrityBrokenRef.current = false;
    setState((s) => ({
      ...s,
      phase: 'positioning',
      instruction: placeFaceInstruction(tRef.current),
      activeChallenge: null,
      completedCount: 0,
      positionGuidance: null,
      multipleFaces: false,
    }));
  }, [askPlan, cancelTimer, config]);

  // ── Per-frame entry point ──────────────────────────────────────────────────
  /**
   * A different face is in frame, or one returned after an absence.
   *
   * `substituted` ends the session: nothing performed so far can be attributed
   * to whoever is there now. `reacquired` is not proof — people look away — but
   * nothing vouches for the returning face either, so the challenges are
   * restarted rather than inherited.
   *
   * Mid-capture the verdict is RECORDED, not shown: re-laying out the screen
   * while a capture (or flash overlay) is running is a separate class of bug,
   * so the flow reports it once capture is done.
   */
  const onFaceIntegrityBroken = useCallback(
    (kind: 'substituted' | 'reacquired') => {
      const phase = stateRef.current.phase;
      if (isTerminal(phase)) return;
      integrityBrokenRef.current = true;
      // The selfie must come from one unbroken run of one face.
      selfiesRef.current.clear();
      // Counted whether or not it is shown: a session with several
      // discontinuities is worth flagging even when each one was recoverable.
      flash.recordGlitch();
      if (isSettled(phase)) return;

      cancelTimer();
      if (kind === 'substituted') {
        setState((s) => ({ ...s, ...INTEGRITY_FAILED_PATCH, instruction: lineIn(tRef, 'presence.failed.restart') }));
        return;
      }

      restartRun();
    },
    [cancelTimer, flash, restartRun],
  );

  const onFace = useCallback(
    (data: LivenessFaceData) => {
      const phase = stateRef.current.phase;
      if (isTerminal(phase)) return;

      lastFaceSeenRef.current = Date.now();

      // "Leave verification?" is up: only the continuity guard watches, so a
      // face that stays is still vouched for; a break waits for Keep going.
      if (pausedRef.current) {
        if (data.faceCount > 1 || continuityRef.current.update(data, Date.now()) !== 'same') {
          brokeWhilePausedRef.current = true;
        }
        return;
      }

      if (!stateRef.current.faceDetected) {
        setState((s) => ({ ...s, faceDetected: true }));
      }

      // Multiple-faces guard — pause everything until a single face returns.
      //
      // Runs in EVERY non-terminal phase, including the flash and the capture
      // itself. It used to be suppressed once the phase had settled, to keep
      // the layout still underneath the flash's cutout — but that put the blind
      // spot exactly where it matters most: the flash IS the liveness
      // measurement, and the capture is the frame that becomes the selfie, so a
      // second face arriving during either went unrecorded. A misaligned hole
      // is a cosmetic defect; an unnoticed second face is the thing the check
      // exists to catch. Flutter has never gated this either.
      //
      // The layout concern is handled where it belongs — the banner is
      // suppressed at RENDER time during a flash, so the state is still true
      // while nothing moves.
      if (data.faceCount > 1) {
        if (isSettled(phase)) {
          // The flash and the shutter are the two moments that actually prove
          // liveness. There is no useful guidance to show mid-sequence, so
          // instead of prompting, the session is marked BROKEN — the flash
          // aborts and the capture refuses. Flagging without breaking is what
          // made a second face during the flash have no effect at all.
          integrityBrokenRef.current = true;
        }
        holdRef.current.reset(); // the hold restarts once a single face is back
        // No still taken while a second face is in view is the selfie.
        selfiesRef.current.note(false);
        captureGateRef.current.miss();
        if (!stateRef.current.multipleFaces) {
          cancelTimer();
          setState((s) => ({
            ...s,
            multipleFaces: true,
            instruction: isSettled(s.phase) ? s.instruction : lineIn(tRef, 'presence.position.multipleFaces'),
            wrongGesture: false,
          }));
          if (!isSettled(phase)) speak(lineIn(tRef, 'presence.position.multipleFaces'));
        }
        return;
      }
      if (stateRef.current.multipleFaces) {
        // Single face restored — resume the current challenge timer.
        const resume = stateRef.current.phase === 'challenge';
        setState((s) => ({ ...s, multipleFaces: false }));
        if (resume) {
          const current = trackerRef.current!.current;
          if (current) {
            xHistoryRef.current = [];
            earHistoryRef.current = [];
            processingRef.current = false;
            const timeout = config?.timeoutPerChallenge ?? current.config.timeoutSeconds;
            setState((s) => ({ ...s, instruction: challengeInstruction(current.config.type, tRef.current) }));
            startTimer(timeout);
          }
        }
      }

      // Same face as a moment ago? Nothing here identifies anyone — it only
      // rejects a substitution, which is what stops one person performing the
      // challenges while another is photographed.
      const continuity = continuityRef.current.update(data, Date.now());
      if (continuity === 'substituted' || continuity === 'reacquired') {
        onFaceIntegrityBroken(continuity);
        return;
      }

      responseWatchRef.current.seen(data, Date.now());
      respondedAtRef.current = responseWatchRef.current.respondedAt;

      checkPosition(data);
      // Every face feeds the resting pose and the stillness check, whatever
      // the phase: the person rests while positioning and during the flash.
      selfiesRef.current.observe(data, Date.now());

      const s = stateRef.current;
      // Score the frame as the selfie, all through the gestures and the final
      // capture. During the gestures a new best asks the screen for a still.
      // A still in flight is kept only if every frame while it is taken passes
      // the selfie gate (lib/selfie-candidates.ts note).
      const placed = facePlaced(data, faceWindowRef.current);
      if (s.phase === 'challenge' || s.phase === 'capturing') {
        const { verdict, score } = selfiesRef.current.consider(data);
        selfiesRef.current.note(placed && (verdict === 'kept' || verdict === 'worse'));
        if (s.phase === 'challenge' && placed && s.positionGuidance == null && s.lightingGuidance == null) {
          const shot = selfiesRef.current.shoot(verdict, score, Date.now());
          if (shot) callbacksRef.current.onSelfieShot?.(data, shot);
        }
        if (s.phase === 'capturing') {
          onCaptureFrame(data);
          return;
        }
      } else {
        selfiesRef.current.note(placed);
      }
      if (s.phase === 'positioning') {
        const gate = flashGateRef.current;
        if (gate) {
          // Flash-only. Advancing on a single good frame meant the screen
          // flashed at a face that was merely passing through the right
          // distance, before the "come closer / more light" guidance had any
          // chance to show — and before lighting had actually been measured.
          // Gestures don't need this because they take seconds and re-check
          // framing throughout; nothing follows the flash, so it does.
          const verdict = gate.update({
            framed: s.positionGuidance == null,
            lit: s.lightingGuidance == null && !colourHoldRef.current,
            lightingConfirmed: lightingSampledRef.current,
            now: Date.now(),
          });
          if (s.positionGuidance) speak(positionGuidanceText(s.positionGuidance, tRef.current));
          if (verdict.ready) startNextChallenge();
          return;
        }
        // Advance only at the right distance AND with acceptable lighting,
        // and only after the ready pause: a beat of "Hold still" so the person
        // has settled and is listening when the first gesture is asked for.
        if (s.positionGuidance == null && s.lightingGuidance == null && !colourHoldRef.current) {
          const now = Date.now();
          const ready = readyPauseStep(readyAtRef.current, now);
          readyAtRef.current = ready.readyAt;
          // Core's head directions are on their way: a moment more of the
          // pause rather than an order the SDK picked itself.
          const waiting = !ready.go || plannerRef.current.gate(now) === 'wait';
          if (waiting) {
            // The pause is over but the plan is not here: keep it over.
            if (ready.go) readyAtRef.current = now - READY_PAUSE_MS;
            const holdStill = holdStillLine();
            if (s.instruction !== holdStill) setState((st) => (st.phase === 'positioning' ? { ...st, instruction: holdStill } : st));
            return;
          }
          readyAtRef.current = null;
          // Held still and facing the camera: this is the person at rest.
          restPitchRef.current = data.headEulerAngleX;
          startNextChallenge();
        } else {
          // Out of place: the pause starts again once they are back.
          leaveReadyPause();
          if (s.positionGuidance) speak(positionGuidanceText(s.positionGuidance, tRef.current));
        }
        return;
      }

      if (s.phase === 'challenge') {
        if (processingRef.current) return;
        if (s.positionGuidance != null) {
          // Gesture detection is unreliable at the wrong distance — also tell the
          // user to move closer/further (deduped by the speaker), matching Flutter
          // which speaks position guidance whenever it changes, in any phase.
          holdRef.current.reset(); // the hold restarts once the face is back
          speak(positionGuidanceText(s.positionGuidance, tRef.current));
          return;
        }
        // Block gestures from passing in poor light — the native signals are noisy
        // when it's too dark/bright, so a gesture must not register (and the selfie
        // must not auto-capture) until the user is in good lighting. The banner
        // already tells them to fix it.
        if (s.lightingGuidance != null) {
          // Reset the gesture windows so a half-formed gesture from the dark frames
          // can't complete the instant lighting recovers.
          xHistoryRef.current = [];
          earHistoryRef.current = [];
          holdRef.current.reset();
          return;
        }
        // Passive Liveness: the hold passes on its own after a steady moment
        // of a centred face; there is no gesture to read.
        if (trackerRef.current!.current?.config.type === 'hold') {
          if (holdRef.current.update(faceCentred(data), Date.now())) onChallengePassed();
          return;
        }
        // Update history windows.
        xHistoryRef.current = pushHistory(xHistoryRef.current, data.headEulerAngleX);
        earHistoryRef.current = pushHistory(earHistoryRef.current, eyeAverageOpenProbability(data));
        checkGesture(data);
      }
    },
    // checkGesture is defined below and stable via refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cancelTimer, checkPosition, config, holdStillLine, leaveReadyPause, onChallengePassed, onFaceIntegrityBroken, speak, startNextChallenge, startTimer],
  );

  // checkGesture reads the current challenge + histories from refs.
  const checkGesture = useCallback(
    (data: LivenessFaceData) => {
      const current = trackerRef.current!.current;
      if (!current) return;
      const type = current.config.type;
      if (type === 'hold') return; // timed in onFace, not detected here
      if (isDirectionChallenge(type)) {
        // The wrong way is never a failure and never a red warning: it does
        // not count, and after a second of it the narrator shows the way again.
        const step = directionWatchRef.current.frame(type, data, restPitchRef.current, Date.now());
        if (step.done) onChallengePassed();
        else if (step.wrongWay) setWrongWayCount((n) => n + 1);
        return;
      }
      // The iOS Vision pitch is a landmark proxy that gets contaminated when the
      // head turns (turning shifts the nose-vs-eyeline geometry and reads as a
      // nod). Reject nod while the head is meaningfully turned so a turn can't
      // false-trigger a nod. (Android ML Kit pitch is robust; this guard is
      // harmless there.)
      const detected =
        type === 'nod'
          ? detectNod(xHistoryRef.current) && Math.abs(data.headEulerAngleY) < 18
          : type === 'turn'
            ? detectTurn(data.headEulerAngleY)
            : type === 'blink'
              ? detectBlink(earHistoryRef.current)
              : detectSmile(data.smilingProbability);

      if (detected) {
        onChallengePassed();
        return;
      }

      // Wrong-gesture feedback — user is clearly doing a DIFFERENT gesture.
      const isTurning = detectTurn(data.headEulerAngleY);
      const isSmiling = detectSmile(data.smilingProbability);
      const wrong =
        type === 'nod'
          ? isTurning || isSmiling
          : type === 'turn'
            ? isSmiling
            : type === 'blink'
              ? isTurning || isSmiling
              : isTurning;
      if (wrong !== stateRef.current.wrongGesture) {
        setState((s) => ({ ...s, wrongGesture: wrong }));
      }
    },
    [onChallengePassed],
  );

  /**
   * Waits for a face detection that lands AFTER this call, up to `timeoutMs`.
   *
   * Deliberately not a recency check on the last-seen timestamp: a stamp from
   * just before the face left still falls inside any short window, and that is
   * exactly the blank-selfie case — the flash finishes, nobody is there, and the
   * shutter fires on an empty frame anyway. Demanding a NEW detection, with the
   * overlay gone and detection reliable again, means the face has to be there
   * now rather than have been there a moment ago.
   */
  const awaitFreshFace = useCallback(async (timeoutMs: number): Promise<boolean> => {
    const since = Date.now();
    const deadline = since + timeoutMs;
    while (Date.now() < deadline) {
      const seen = lastFaceSeenRef.current;
      if (seen !== null && seen > since) return true;
      await new Promise((r) => setTimeout(r, 60));
    }
    return false;
  }, []);

  const onNoFace = useCallback(() => {
    continuityRef.current.reportNoFace();
    if (pausedRef.current) return;
    // A still being taken as the face leaves is not the selfie.
    selfiesRef.current.note(false);
    captureGateRef.current.miss();
    holdRef.current.reset(); // a hold needs an unbroken face
    // Gone for ~1s on the final capture, the run is broken: the selfie must
    // come from the same live run as the gestures, not whatever comes back.
    if (
      stateRef.current.phase === 'capturing' &&
      captureGateRef.current.noFace(lastFaceSeenRef.current, Date.now())
    ) {
      selfiesRef.current.clear();
      cancelTimer();
      setState((s) => ({ ...s, phase: 'failed', failureReason: 'face_lost', activeChallenge: null, positionGuidance: null }));
      // Said, as web says it; the panel shows its own message.
      speak(lineIn(tRef, 'presence.failed.faceLost'));
      return;
    }
    leaveReadyPause();
    if (!stateRef.current.faceDetected) return;
    if (isTerminal(stateRef.current.phase)) return;
    setState((s) => ({ ...s, faceDetected: false, positionGuidance: null, multipleFaces: false }));
  }, [cancelTimer, leaveReadyPause, speak]);

  const setLighting = useCallback(
    (guidance: LightingGuidance | null) => {
      // The sampler has produced a real reading — "no warning" now means
      // measured-OK rather than not-yet-known.
      lightingSampledRef.current = true;
      const prev = stateRef.current.lightingGuidance;
      const phase = stateRef.current.phase;
      setState((s) => {
        if (guidance === s.lightingGuidance) return s;
        // Lighting only matters before/while reaching capture.
        if (isSettled(s.phase) || isTerminal(s.phase)) {
          return s.lightingGuidance != null ? { ...s, lightingGuidance: null } : s;
        }
        return { ...s, lightingGuidance: guidance };
      });
      // The banner stays as it is; its short line is said once when it
      // appears, as web and Flutter do.
      if (guidance != null && guidance !== prev && announceRef.current && !pausedRef.current && !isSettled(phase) && !isTerminal(phase)) {
        speak(lightingSpokenText(guidance, tRef.current));
      }
      // During a challenge, pause the per-challenge timer while lighting is poor so
      // the user isn't timed out while moving to better light, and resume when it
      // recovers (mirrors the multi-face pause). Gestures themselves are blocked in
      // the onFace handler until lighting is good.
      if (phase === 'challenge') {
        if (guidance != null && prev == null) {
          cancelTimer();
        } else if (guidance == null && prev != null) {
          const current = trackerRef.current?.current;
          if (current) {
            xHistoryRef.current = [];
            earHistoryRef.current = [];
            holdRef.current.reset();
            startTimer(config?.timeoutPerChallenge ?? current.config.timeoutSeconds);
          }
        }
      }
    },
    [cancelTimer, startTimer, config, speak],
  );

  const setCameraColour = useCallback(
    (colour: ColourState) => {
      // Colour only decides whether the check may START: once it has, the
      // recording carries the rest to the server's own review.
      const before = stateRef.current.phase === 'positioning' || stateRef.current.phase === 'loading';
      const hold = before && colourHoldsStart(colour);
      const none = before && colour.verdict === 'no_colour';
      colourHoldRef.current = hold;
      if (hold) leaveReadyPause();
      const wasNone = stateRef.current.noColour;
      setState((s) => (s.noColour === none ? s : { ...s, noColour: none }));
      // Said once as the notice appears, as the lighting line is.
      if (none && !wasNone && announceRef.current && !pausedRef.current) {
        speak((tRef.current ?? defaultText)('general.camera.noColour'));
      }
    },
    [leaveReadyPause, speak],
  );

  const markComplete = useCallback(() => {
    if (stateRef.current.phase !== 'capturing') return;
    cancelTimer();
    setState((s) => ({
      ...s,
      phase: 'complete',
      // "Capture complete", spoken and shown as on web (user, 2026-12-11).
      // The step closing next lets it finish (speech.ts finish()).
      instruction: lineIn(tRef, 'presence.capture.complete'),
      activeChallenge: null,
      positionGuidance: null,
    }));
  }, [cancelTimer]);

  const reset = useCallback(() => {
    cancelTimer();
    if (passTimeoutRef.current) clearTimeout(passTimeoutRef.current);
    trackerRef.current = new ChallengeTracker(pickChallenges(config));
    // A retry is a new attempt, with a plan of its own.
    askPlan();
    readyAtRef.current = null;
    directionWatchRef.current.reset();
    promptsRef.current.reset();
    xHistoryRef.current = [];
    earHistoryRef.current = [];
    holdRef.current.reset();
    processingRef.current = false;
    selfiesRef.current.reset();
    captureGateRef.current.reset();
    speakerRef.current?.reset();
    // A retry is a fresh session: whoever is in frame now becomes the reference.
    continuityRef.current.reset();
    responseWatchRef.current.reset();
    respondedAtRef.current = 0;
    flashGateRef.current?.reset();
    lastFaceSeenRef.current = null;
    integrityBrokenRef.current = false;
    // A retry runs the whole check again, INCLUDING a fresh colour sequence —
    // reusing the previous one would hand an attacker the answer.
    flash.reset();
    flashRetriesRef.current = 0;
    setFellBack(false);
    setState({
      phase: 'positioning',
      instruction: placeFaceInstruction(tRef.current),
      activeChallenge: null,
      timeoutRemaining: 0,
      completedCount: 0,
      totalCount: trackerRef.current.totalCount,
      positionGuidance: null,
      lightingGuidance: null,
      noColour: false,
      multipleFaces: false,
      wrongGesture: false,
      faceDetected: false,
      failureReason: null,
    });
  }, [askPlan, cancelTimer, config]);

  const landSelfieShot = useCallback((shot: SelfieShot, uri: string | null, face: StillFace | null) => {
    selfiesRef.current.land(shot, uri, face);
  }, []);

  const stillConfirmed = useCallback(() => captureGateRef.current.stillConfirmed(), []);

  const retakeStill = useCallback(() => {
    if (stateRef.current.phase !== 'capturing') return;
    if (captureGateRef.current.reopen(Date.now()) === 'give_up') {
      selfiesRef.current.clear();
      cancelTimer();
      setState((s) => ({ ...s, phase: 'failed', failureReason: 'face_lost', activeChallenge: null, positionGuidance: null }));
      speak(lineIn(tRef, 'presence.failed.faceLost'));
      return;
    }
    const line = placeFaceInstruction(tRef.current);
    setState((s) => (s.phase === 'capturing' ? { ...s, instruction: line } : s));
    speak(line);
  }, [cancelTimer, speak]);

  /**
   * Surfaces a failure detected during `capturing` and deliberately withheld.
   *
   * Called by the capture path once the still is done, so the re-layout happens
   * against a settled screen. The Flutter SDK learned this the hard way: failing
   * mid-capture moved the preview circle out from under the flash overlay's
   * cutout, which is measured once when the flash starts.
   */
  const reportIntegrityFailure = useCallback(() => {
    if (!integrityBrokenRef.current) return;
    if (stateRef.current.phase === 'complete') return;
    cancelTimer();
    setState((s) => ({ ...s, ...INTEGRITY_FAILED_PATCH, instruction: lineIn(tRef, 'presence.failed.restart') }));
  }, [cancelTimer]);

  // ── "Leave verification?" (questionPause.ts) ──────────────────────────────
  useEffect(() => {
    if (paused) {
      if (pausedRef.current) return;
      pausedRef.current = true;
      brokeWhilePausedRef.current = false;
      nextHeldRef.current = false;
      countdownRef.current.pause();
      holdRef.current.reset();
      speakerRef.current?.stop();
      if (stateRef.current.phase === 'flash') flashCutRef.current = { cut: true, rerun: false };
      return;
    }
    if (!pausedRef.current) return;
    pausedRef.current = false;
    countdownRef.current.resume();
    const s = stateRef.current;
    const resume = questionResume({
      phase: s.phase,
      broke: brokeWhilePausedRef.current,
      nextHeld: nextHeldRef.current,
      flashCut: flashCutRef.current.rerun,
    });
    brokeWhilePausedRef.current = false;
    nextHeldRef.current = false;
    switch (resume) {
      case 'restart-run':
        // Counted as any discontinuity is; the selfie must come from one run.
        selfiesRef.current.clear();
        flash.recordGlitch();
        flashCutRef.current = { cut: false, rerun: false };
        restartRun();
        return;
      case 'restart-challenge': {
        // The current challenge again, with a full clock and cleared windows,
        // as a second face leaving does.
        const current = trackerRef.current?.current;
        if (!current) return;
        xHistoryRef.current = [];
        earHistoryRef.current = [];
        holdRef.current.reset();
        directionWatchRef.current.reset();
        processingRef.current = false;
        const timeout = config?.timeoutPerChallenge ?? current.config.timeoutSeconds;
        setState((st) => ({ ...st, timeoutRemaining: timeout, wrongGesture: false, multipleFaces: false }));
        // In poor light the lighting pause keeps it stopped, and starts it
        // when the light recovers.
        if (s.lightingGuidance == null) startTimer(timeout);
        return;
      }
      case 'next-challenge':
        startNextChallenge();
        return;
      case 'rerun-flash':
        flashCutRef.current = { cut: false, rerun: false };
        setFlashAttempt((a) => a + 1);
        return;
      case 'restart-capture':
        captureGateRef.current.reset();
        return;
      case 'restart-ready':
        readyAtRef.current = null;
        flashGateRef.current?.reset();
        return;
      case 'nothing':
        return;
    }
  }, [paused, config, flash, restartRun, startNextChallenge, startTimer]);

  // Cleanup timers + speech on unmount. With the selfie taken, the phrase
  // being said is heard out and nothing after it is said; before that, the
  // voice stops at once (speech.ts leaveSpeaker).
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelTimer();
      if (passTimeoutRef.current) clearTimeout(passTimeoutRef.current);
      leaveSpeaker(speakerRef.current, stateRef.current.phase);
    };
  }, [cancelTimer]);

  return useMemo(
    () => ({
      ...state,
      onFace,
      onNoFace,
      awaitFreshFace,
      setLighting,
      setCameraColour,
      markComplete,
      stillConfirmed,
      retakeStill,
      setFaceWindow,
      reset,
      shouldCapture: state.phase === 'capturing',
      shouldFlash: state.phase === 'flash',
      completeFlash,
      flashAttempt,
      // A flash-only check that fell back to gestures ran both.
      effectiveMode: fellBack ? 'both' : (config?.mode ?? 'gestures'),
      // The prompts that ran, in order, for the claim: the server's
      // shape-from-movement verdict depends on whether a turn was asked for.
      challenges: livenessPrompts(
        config?.mode ?? 'gestures',
        trackerRef.current!.all.map((e) => e.config.type),
        fellBack,
      ),
      // Read through a function: the times live in a ref, like integrity below.
      promptTimes: () => promptsRef.current.report(recordingStart()),
      flashResult: flash.result(),
      faceGlitches: flash.glitches(),
      // The flash IS a step, so it gets a dot. Without this the indicator
      // claimed the check was finished while the longest, most visible part of
      // it was still to come — and in flash-only mode it showed no steps at all.
      totalCount: state.totalCount + (flashIsStep ? 1 : 0),
      completedCount: state.completedCount + (flashIsStep && flash.result() !== null ? 1 : 0),
      integrityBroken: integrityBrokenRef.current,
      // Read through a function, not a snapshot: integrity is recorded in a ref
      // (deliberately — re-laying out mid-flash is its own class of bug), and a
      // ref write does not re-render. Anything consulting it from a callback
      // created BEFORE the flash would otherwise read the pre-flash value, which
      // is precisely the window a substitution happens in.
      isCompromised: () => integrityBrokenRef.current,
      pausedForQuestion: () => pausedRef.current,
      reportIntegrityFailure,
      landSelfieShot,
      respondedAtRef,
      wrongWayCount,
      directionSides: directionSidesOf(trackerRef.current!, state.phase, state.activeChallenge),
      directionPlanId: () => plannerRef.current.directionPlanId,
      flashColours: () => plannerRef.current.startFlash(),
    }),
    [state, onFace, onNoFace, awaitFreshFace, setLighting, setCameraColour, markComplete, stillConfirmed, retakeStill, setFaceWindow, reset, reportIntegrityFailure, landSelfieShot, flash, completeFlash, flashAttempt, fellBack, config?.mode, wrongWayCount],
  );
}

// Re-export the challenge pool so the avatar/UI can label upcoming gestures.
export { CHALLENGE_POOL, DEFAULT_LIVENESS_CONFIG };
