// ---------------------------------------------------------------------------
// verificationStore — the flow store (mirrors Flutter's VerificationNotifier + VerificationState).
//
// One store per modal instance via `createVerificationStore(config)`, so the flow state
// and its resolved API client are scoped to a single launch. The React layer
// exposes it through context + a `useStore` selector hook.
//
// The state SHAPES live in ./state.ts and the pure derivations in ./derive.ts
// (200-line rule); this file is the store factory and its actions. Both are
// re-exported below so existing importers are unaffected.
// ---------------------------------------------------------------------------

import { createStore } from 'zustand/vanilla';

import { createVerificationApi, type VerifyRequest } from '../services/api';
import { declinedChannelForStep, declinedRefusalOf } from '../lib/session-declined';

import { resolveBaseUrl, normalizeBrandingUrls } from '../services/resolveUrl';
import { withRetry } from '../services/retry';
import { withoutAttestation } from '../services/fingerprint';
import { submissionFingerprint, uploadDeviceIdSource } from '../services/device-intel/submission';
import { warmPlayIntegrity } from '../services/device-intel/attestation';
import type { VerificationStep, ResolvedVerificationConfig } from '../types/config';
import type { MountedWorkflow } from '../services/workflowGate';
import { INITIAL_SERVER_CONFIG, describeConfigError, type ServerConfigState } from './serverConfig';
import { servedTestResultPickerOn, testResultAskDue } from '../lib/testResult';
import { storeText } from './text';
import {
  EMPTY_BUSINESS,
  EMPTY_BUSINESS_APPLICATION,
  EMPTY_BUSINESS_CHECK,
  type MultiIdSlot,
  type VerificationMediaIds,
  type VerificationSubmissionResult,
  type VerificationState,
  type VerificationStore,
} from './state';
import { nextStepAfter, nfcDecision, openingStep, previousStepBefore } from './derive';
// The steps that make up ONE ID's evidence. Leaving this set is what ends a
// multi-ID check: the leg has several exits depending on the ID.
import { ID_EVIDENCE_STEPS, backSkipsSoleOptionPicker, multiIdJumpReopenStep, multiIdReopenStep } from './multi-id-back';

/** The 1-based check the applicant is on, or undefined outside a multi-ID run.
 *  Only emitted once a slot has been COMMITTED — on an ordinary run the field
 *  would be a constant 1 on every entry, which is noise. */
function multiIdSlotOf(s: VerificationState): number | undefined {
  return s.multiIdSlots.length > 0 ? s.multiIdSlots.length + 1 : undefined;
}

/** The ID selected at this moment — see StepLogEntry.idType. */
function selectedIdTypeOf(s: VerificationState): string | undefined {
  return s.selectedIdType ?? undefined;
}

/** These media ids with one side of the ID document (its photo and its
 *  recording) cleared. The run-level uploads are kept. */
function withoutSide(mediaIds: VerificationMediaIds, side: 'front' | 'back'): VerificationMediaIds {
  return side === 'front'
    ? { ...mediaIds, documentFront: undefined, documentFrontVideo: undefined }
    : { ...mediaIds, documentBack: undefined, documentBackVideo: undefined };
}

/**
 * A committed ID pulled back into the working capture with what it captured:
 * changing or retaking an ID must not mean re-photographing a document that is
 * still perfectly good. Exactly its documents and chip read, so nothing of
 * another ID stays. Its review comes back with it, so Back reopens the capture
 * on the photos it took rather than on the camera.
 */
function reopenedSlot(s: VerificationState, slot: MultiIdSlot) {
  return {
    selectedIdType: slot.idType,
    idNumber: slot.idNumber ?? null,
    documentPreview: slot.preview ?? null,
    mediaIds: {
      ...s.mediaIds,
      documentFront: slot.documentFront,
      documentBack: slot.documentBack,
      documentFrontVideo: slot.documentFrontVideo,
      documentBackVideo: slot.documentBackVideo,
    },
    chipData: slot.chipData ?? null,
    chipSimulated: false,
    // The photo page's code held is of the ID being left, not this one.
    mrzScan: null,
    mrzScanSide: null,
  };
}

/** The check being walked, as a slot: what a commit stores, and what a draft keeps. */
function workingSlot(s: VerificationState, idType: MultiIdSlot['idType']): MultiIdSlot {
  return {
    idType,
    ...(s.idNumber ? { idNumber: s.idNumber } : {}),
    ...(s.mediaIds.documentFront ? { documentFront: s.mediaIds.documentFront } : {}),
    ...(s.mediaIds.documentBack ? { documentBack: s.mediaIds.documentBack } : {}),
    ...(s.mediaIds.documentFrontVideo ? { documentFrontVideo: s.mediaIds.documentFrontVideo } : {}),
    ...(s.mediaIds.documentBackVideo ? { documentBackVideo: s.mediaIds.documentBackVideo } : {}),
    ...(s.chipData ? { chipData: s.chipData } : {}),
    // The review travels with its ID; the next ID opens on its own camera.
    ...(s.documentPreview && s.documentPreview.idType === idType ? { preview: s.documentPreview } : {}),
  };
}

/** The drafts without the one at `index` (its check was committed). */
function draftsWithout(s: VerificationState, index: number): VerificationState['multiIdDrafts'] {
  if (!s.multiIdDrafts?.[index]) return s.multiIdDrafts;
  const { [index]: _committed, ...rest } = s.multiIdDrafts;
  return rest;
}

/** The screen an ID's evidence opens on: its number, or its photo. */
function evidenceStepFor(s: VerificationState, idType: string): VerificationStep {
  const def = resolveIdTypeDefinition(s.selectedCountry ?? s.config.country ?? '', idType);
  return def?.requiresDocumentCapture === false ? 'id-input' : 'document-capture';
}

/** The active multi-ID plan for the store's current state, or null. */
function multiIdPlanFor(s: VerificationState): ReturnType<typeof multiIdPlan> {
  return multiIdPlan(
    { ...s.config, country: s.selectedCountry ?? s.config.country },
    { multiIdSlotIndex: s.multiIdSlotIndex, multiIdSlots: s.multiIdSlots, multiIdHeldSlots: s.multiIdHeldSlots },
    s.serverConfig.status === 'ready' ? offeredIdTypeRows(s.serverConfig.idTypes, s.config) : [],
  );
}
import { recordStep, resetStepLog } from '../lib/step-log';
import { resetAutoLocate, resetCurrentFix } from '../lib/address-current-location';
import { resetCaptureCameras } from '../lib/capture-cameras';
import { multiIdPlan } from '../lib/multi-id';
import { offeredIdTypeRows } from '../lib/offered-id-types';
import { resolveIdTypeDefinition } from '../config/idTypes';
import { buildVerifyRequest } from './submit';
import { isBusinessFlow } from '../config/business';
import { submittedDocumentStills, withDocumentRecording } from './document-recording-landing';
import { createDocumentRecordingUploads, SUBMIT_RECORDING_WAIT_MS } from '../lib/documentRecordingUploads';
import { countryPickWithHint, heldDocumentCountryHint, switchedDocumentCountry } from './document-country';
import { IDLE_SELFIE_UPLOAD } from '../lib/selfie-upload-wait';
import { reserveSilentFrame, settleSilentFrame } from '../lib/silentCapture';
import { resetBusinessCheck, runBusinessCheck, setManualEntry, setRegion } from './businessCheck';
import { addressBookActions, EMPTY_ADDRESS_BOOK_FLOW } from './addressBook';
import { reusedAddressStep } from '../lib/address-book';
import {
  ensureSessionForSubmit,
  remountAttemptSession,
  startAttemptSession,
  watchSessionProgress,
} from './session';
import { remountFixes } from '../services/mount-user-token';
import { applicantMediaCaptured, buildApplicantVerifyRequest } from './submitApplicant';
import { keptIdType } from '../lib/resubmit';
import { documentPeopleReducer } from '../config/documentPeople';
import { keepPresenceToken } from '../presence/store';
import { captureMediaOf, fileSha256, makeCaptureProof, requestDocumentMediaIds, signedFilesOf, type CaptureProof } from '../liveness/signedCapture';
import { OS } from '../utils/platform';
import { servedColourCheck } from '../lib/camera-colour-switch';

export * from './state';
export {
  effectiveCountry,
  livenessEnabled,
  nfcEnabled,
  nextStepAfter,
  previousStepBefore,
  stepOrderOptions,
  stepProgress,
} from './derive';

/**
 * `serverConfig` may be PRELOADED: resolving a workflow already returns the
 * org's ID-type allowlist and branding, so seeding it here means the flow never
 * makes the separate `/config` call — and never renders the loading state for
 * data it already has.
 *
 * `workflow` is the version a workflow mount resolved: a session resumed on
 * another version switches the flow to its own (store/session.ts).
 */
export function createVerificationStore(
  config: ResolvedVerificationConfig,
  serverConfig?: ServerConfigState,
  workflow?: MountedWorkflow,
): VerificationStore {
  const baseUrl = resolveBaseUrl(config.apiKey, config.devUrl);
  // Uploads carry the per-install device id (X-Myaza-Device-Id) while Device
  // Intelligence is on — the same value the fingerprint's deviceId carries.
  //
  // Every refusal the client sees passes `onRefusal`: a declined session is
  // refused on EVERY request from then on (start, progress, uploads, verify,
  // the contact check that declined it), so one place catches them all and
  // no step can show it as something to try again. Bound late: the store
  // exists by the time any request settles.
  //
  // Uploads name the attempt session as the web SDK's do, read at upload time
  // (the session starts after the client is built).
  const api = createVerificationApi(baseUrl, config.apiKey, {
    deviceId: uploadDeviceIdSource(config),
    sessionId: () => store.getState().sessionId,
    onRefusal: (err) => {
      const declined = declinedRefusalOf(err);
      if (declined) store.getState().markDeclined(declined);
    },
    // The document photos the app's own camera took, hashed for the signed capture.
    cameraUploads: {
      hash: (uri) => fileSha256(uri),
      keep: (mediaId, sha256) => store.getState().setUploadSha256(mediaId, sha256),
    },
  });

  // Document recordings still uploading after their capture step moved on.
  // Scoped to this store, so to this launch: a new launch starts with none.
  const documentRecordings = createDocumentRecordingUploads();

  const store = createStore<VerificationState>((set, get) => {
    function emitStepChange(step: VerificationStep): void {
      config.onStepChange?.(step);
    }

    // The tester's Test result sheet (lib/testResult.ts): a move on from the
    // opening step, while the sheet is due, is held until the tester answers
    // it. Its Continue saves the pick and makes the move; closing it drops the
    // move, so the tester stays on the step.
    let heldMove: (() => void) | null = null;
    function holdsForTestResult(move: () => void): boolean {
      const s = get();
      if (s.currentStep !== openingStep(s) || !testResultAskDue(s)) return false;
      heldMove = move;
      if (!s.testResultAsking) set({ testResultAsking: true });
      return true;
    }

    return {
      config,
      api,

      currentStep: 'consent',
      sessionId: null,
      sessionUrl: null,
      cancelled: null,
      declined: null,
      repeatRefused: null,
      businessCheck: { ...EMPTY_BUSINESS_CHECK },
      selectedCountry: null,
      countryAutoPicked: false,
      // A send-back that did not ask for the ID keeps the original one: the
      // ID steps are narrowed out, so the kept ID is selected here instead.
      // A restored session only overwrites it with a saved pick.
      selectedIdType: keptIdType(config.resubmit) as VerificationState['selectedIdType'],
      idNumber: null,
      multiIdSlotIndex: 0,
      multiIdSlots: [],
      multiIdHeldSlots: [],
      documentPreview: null,
      documentCountryHint: null,
      holderNationality: null,
      selfiePreviewUri: null,
      selfieScene: null,
      selfieUpload: IDLE_SELFIE_UPLOAD,
      mediaIds: {},
      uploadSha256: {},
      submissionResult: null,
      serverConfig: serverConfig ?? INITIAL_SERVER_CONFIG,
      documentScanPhase: 'front',
      documentCapturePhase: 'front',
      selfieHandingOver: false,
      immersiveCapture: false,
      flashPaint: null,
      livenessCameraOn: false,
      navDirection: 'forward' as const,
      questionnaireAnswers: {},
      bankAccount: null,
      contact: {},
      contactChallenge: null,
      business: EMPTY_BUSINESS,
      businessApplication: EMPTY_BUSINESS_APPLICATION,
      supportingDocuments: [],
      applicantKeyPersonId: null,
      keyPeopleInvites: [],
      captureIntegrity: null,
      silentFrames: [],
      mrzScan: null,
      mrzScanSide: null,
      chipData: null,
      chipSimulated: false,
      poaDocumentType: null,
      poaFileName: null,
      poaCountry: null,
      address: null,
      addressBookReuse: null,
      addressBookFlow: EMPTY_ADDRESS_BOOK_FLOW,
      addressPhotoPreview: null,
      addressIntroSeen: false,
      businessDocumentGroup: null,
      supportingDocumentIndex: null,
      addressEntranceFraming: false,
      addressSandboxOutcome: null,
      testOutcome: null,
      testOutcomeChosen: false,
      testResultAsking: false,
      testResultChanging: false,
      isLoading: false,
      error: null,

      async loadServerConfig() {
        set((s) => ({ serverConfig: { ...s.serverConfig, status: 'loading' } }));
        try {
          const res = await api.config();
          // Make a local dev server's hardcoded `localhost` logo URL reachable on
          // the Android emulator (rewrites the origin to the SDK base; no-op for
          // production CDN URLs).
          const branding = normalizeBrandingUrls(res.branding, baseUrl);
          // The facts that just landed can add a step AHEAD of the one the flow
          // opened on (the address search step, on a consent-less address
          // flow). Someone still standing on the placeholder's opening step,
          // having done nothing, is moved to the real one; anyone who has
          // moved is left alone. Mirrors Flutter's _loadServerConfig.
          const before = openingStep(get());
          // The platform's camera colour switch: off once any served source
          // said so, the session's snapshot included (lib/camera-colour-switch.ts).
          const colourCheck = servedColourCheck(get().serverConfig.cameraColourCheck, res.cameraColourCheck);
          set({
            serverConfig: {
              status: 'ready',
              idTypes: res.idTypes,
              branding,
              geoCountry: res.geoCountry,
              addressSearch: res.addressSearch,
              addressSearchMode: res.addressSearchMode,
              mapsFrameUrl: res.mapsFrameUrl ?? null,
              addressBook: res.addressBook,
              playIntegrityCloudProjectNumber:
                res.deviceAttestation?.playIntegrityCloudProjectNumber ?? null,
              environment: res.environment,
              ...(colourCheck === false ? { cameraColourCheck: false } : {}),
              // The tester card: on once any served source offered it (lib/testResult.ts).
              ...(get().serverConfig.testResultPicker === true || servedTestResultPickerOn(res.testResultPicker)
                ? { testResultPicker: true }
                : {}),
              fatal: false,
            },
          });
          const after = openingStep(get());
          if (get().currentStep === before && after !== before) set({ currentStep: after });
          // Android signing: prepare Play Integrity now, so it is ready by submit.
          warmPlayIntegrity(OS, res.deviceAttestation?.playIntegrityCloudProjectNumber);
        } catch (err) {
          const described = describeConfigError(err, storeText(get().config));
          set((s) => ({
            serverConfig: { ...s.serverConfig, status: 'error', ...described },
          }));
        }
      },

      setCountry(country) {
        // Changing country invalidates the ID choice: the same key can mean a
        // different document (or none) elsewhere, so it is cleared rather than
        // silently carried across. The one exception is the country a
        // captured document names, picked after "Choose another country":
        // that keeps the document (store/document-country.ts). Any other pick
        // drops the hint.
        set((s) => {
          const hinted = countryPickWithHint(s, country);
          if (hinted) return hinted;
          const same = s.selectedCountry === country;
          return {
            documentCountryHint: null,
            holderNationality: null,
            selectedCountry: country,
            countryAutoPicked: false,
            selectedIdType: same ? s.selectedIdType : null,
            idNumber: same ? s.idNumber : null,
            // A multi-ID run's committed slots belong to the country they were
            // picked in; carrying them into a new one would offer an ID no
            // register there can verify.
            multiIdSlotIndex: same ? s.multiIdSlotIndex : 0,
            multiIdSlots: same ? s.multiIdSlots : [],
            multiIdHeldSlots: same ? s.multiIdHeldSlots : [],
            multiIdDrafts: same ? s.multiIdDrafts : {},
            documentPreview: same ? s.documentPreview : null,
            // The code unlocks only the document it was read from.
            mrzScan: same ? s.mrzScan : null,
            mrzScanSide: same ? s.mrzScanSide : null,
          };
        });
      },

      setCountryAuto(country) {
        get().setCountry(country);
        if (!get().countryAutoPicked) set({ countryAutoPicked: true });
      },

      commitMultiIdSlot(nextStep) {
        set((s) => {
          if (!s.selectedIdType) return {};
          const slot = workingSlot(s, s.selectedIdType);
          // The working evidence is cleared for the next check; the SELFIE and
          // its video are run-level and deliberately untouched. A reopened ID
          // goes back in front of the IDs held behind it.
          return {
            multiIdSlots: [...s.multiIdSlots, slot, ...s.multiIdHeldSlots],
            multiIdHeldSlots: [],
            multiIdSlotIndex: s.multiIdSlotIndex + 1 + s.multiIdHeldSlots.length,
            multiIdDrafts: draftsWithout(s, s.multiIdSlotIndex),
            selectedIdType: null,
            idNumber: null,
            documentPreview: null,
            mediaIds: {
              ...s.mediaIds,
              documentFront: undefined,
              documentBack: undefined,
              documentFrontVideo: undefined,
              documentBackVideo: undefined,
            },
            // The chip belongs to the check just committed; the next one reads
            // its own document (or none).
            chipData: null,
            chipSimulated: false,
            mrzScan: null,
            mrzScanSide: null,
            documentScanPhase: 'front' as const,
            currentStep: nextStep,
          };
        });
      },

      uncommitMultiIdSlot(step) {
        set((s) => {
          const last = s.multiIdSlots[s.multiIdSlots.length - 1];
          if (!last) return {};
          // Stepping back past a reopened ID walks the IDs after it again, so
          // the held ones are dropped.
          return {
            // The check being left keeps what it held, for when it is reached again.
            ...(s.selectedIdType
              ? { multiIdDrafts: { ...s.multiIdDrafts, [s.multiIdSlotIndex]: workingSlot(s, s.selectedIdType) } }
              : {}),
            ...reopenedSlot(s, last),
            multiIdSlots: s.multiIdSlots.slice(0, -1),
            multiIdHeldSlots: [],
            multiIdSlotIndex: Math.max(s.multiIdSlots.length - 1, 0),
            currentStep: step,
          };
        });
      },

      goBackAfterRefusal(step, refused) {
        const s = get();
        const slot = refused ? s.multiIdSlots[refused.index] : undefined;
        if (!refused || !slot || s.selectedIdType != null || !ID_EVIDENCE_STEPS.has(step)) {
          get().goToStep(step);
          return;
        }
        // THAT ID is reopened, on its camera: Continue on its review would
        // send the refused photo again. Its refused side is cleared; the IDs
        // after it are held, committed, until it is committed again.
        const reopened = reopenedSlot(s, slot);
        const target = evidenceStepFor(s, slot.idType);
        set({
          ...reopened,
          documentPreview: null,
          mediaIds: withoutSide(reopened.mediaIds, refused.side),
          multiIdSlots: s.multiIdSlots.slice(0, refused.index),
          multiIdHeldSlots: s.multiIdSlots.slice(refused.index + 1),
          multiIdSlotIndex: refused.index,
          documentScanPhase: 'front',
          immersiveCapture: false,
          navDirection: 'back',
          currentStep: target,
        });
        emitStepChange(target);
      },

      switchDocumentCountry(country, idType) {
        const switched = switchedDocumentCountry(get(), country, idType);
        if (switched) set(switched);
      },

      holdDocumentCountryHint(country, preview) {
        // A multi-ID run's slots and review handover are planned per country.
        if (multiIdPlanFor(get())) return;
        set((s) => heldDocumentCountryHint(s, country, preview));
      },

      clearDocumentPreview() {
        if (get().documentPreview) set({ documentPreview: null });
      },

      keepDocumentPreview(preview) {
        if (!multiIdPlanFor(get())) return;
        set({ documentPreview: preview });
      },

      setIdType(idType) {
        // Another ID's photos, recordings, chip read, review and number are
        // not this one's. A new capture replaces a side before it uploads, but
        // a number-only ID uploads nothing, so picked in place of a
        // photographed one it was committed (and submitted) with that
        // document; and a document ID picked after a number-only one carried
        // its number. The same ID picked again keeps them. A different ID for
        // a reopened slot can change what the IDs after it may be, so they are
        // walked again.
        // A hint is for the ID it was captured as, so it goes too.
        set((s) => {
          if (s.selectedIdType === idType) return {};
          const picked = {
            selectedIdType: idType,
            documentCountryHint: null,
            holderNationality: null,
            idNumber: null,
            mediaIds: withoutSide(withoutSide(s.mediaIds, 'front'), 'back'),
            chipData: null,
            chipSimulated: false,
            mrzScan: null,
            mrzScanSide: null,
            documentPreview: null,
            multiIdHeldSlots: [],
          };
          // A later check walked before, the same ID picked again: what it
          // held comes back (its number, its photos, its review).
          const draft = s.multiIdDrafts?.[s.multiIdSlotIndex];
          return draft?.idType === idType ? { ...picked, ...reopenedSlot({ ...s, ...picked }, draft) } : picked;
        });
      },

      setIdNumber(idNumber) {
        set({ idNumber });
      },

      setMediaId(key, mediaId) {
        set((s) => ({ mediaIds: { ...s.mediaIds, [key]: mediaId } }));
      },

      clearMediaIds(keys) {
        set((s) => {
          const mediaIds = { ...s.mediaIds };
          for (const key of keys) delete mediaIds[key];
          return { mediaIds };
        });
      },

      attachDocumentRecording(side, stillMediaId, recordingMediaId) {
        set((s) => withDocumentRecording(s, side, stillMediaId, recordingMediaId) ?? {});
      },

      trackDocumentRecording(pending) {
        documentRecordings.track(pending);
      },

      forgetStaleDocumentRecordings() {
        documentRecordings.forgetStale();
      },

      setUploadSha256(mediaId, sha256) {
        set((s) => ({ uploadSha256: { ...s.uploadSha256, [mediaId]: sha256 } }));
      },

      setSelfiePreview(uri) {
        set({ selfiePreviewUri: uri });
      },

      setSelfieScene(scene) {
        set({ selfieScene: scene });
      },

      clearSelfie() {
        set((s) => ({
          selfiePreviewUri: null,
          selfieScene: null,
          selfieUpload: IDLE_SELFIE_UPLOAD,
          mediaIds: { ...s.mediaIds, selfie: undefined, livenessVideo: undefined, livenessDepth: undefined },
        }));
      },

      setSelfieUpload(upload) {
        set({ selfieUpload: upload });
      },

      reserveSilentFrame(moment) {
        // Synchronous read-then-write: two captures racing each other can never
        // share a slot or pass the cap.
        const capturedAt = new Date().toISOString();
        const reserved = reserveSilentFrame(get().silentFrames, moment, capturedAt);
        if (!reserved) return null;
        set({ silentFrames: reserved.frames });
        return { index: reserved.index, capturedAt };
      },

      settleSilentFrame(index, capturedAt, mediaId) {
        set((s) => ({ silentFrames: settleSilentFrame(s.silentFrames, index, capturedAt, mediaId) }));
      },

      setDocumentMediaId(mediaId, side) {
        set((s) => ({
          mediaIds: {
            ...s.mediaIds,
            [side === 'front' ? 'documentFront' : 'documentBack']: mediaId,
          },
          documentScanPhase: side === 'front' ? 'back' : 'complete',
        }));
      },

      setQuestionnaireAnswer(key, value) {
        set((s) => {
          const next = { ...s.questionnaireAnswers };
          // An undefined answer is REMOVED rather than stored as undefined, so
          // "unanswered" is one state and not two.
          if (value === undefined) delete next[key];
          else next[key] = value;
          return { questionnaireAnswers: next };
        });
      },

      setBankAccount(entry) {
        set({ bankAccount: entry });
      },

      setContactVerified(channel, destination, token) {
        set((s) => {
          // A fresh proof clears its channel's "server refused this" flag.
          const expired = (s.contact.expired ?? []).filter((c) => c !== channel);
          return {
            contact:
              channel === 'email'
                ? { ...s.contact, emailAddress: destination, emailToken: token, expired }
                : { ...s.contact, phoneNumber: destination, phoneToken: token, expired },
          };
        });
      },

      clearContactProofs(channels) {
        // The server refused these proofs at submit (single-use tokens expire
        // ~30 min after the OTP check, and session restore can resurrect a
        // dead one). Drop the tokens, keep the destinations, flag the steps.
        set((s) => ({
          contact: {
            ...s.contact,
            ...(channels.includes('email') ? { emailToken: undefined } : {}),
            ...(channels.includes('phone') ? { phoneToken: undefined } : {}),
            expired: channels,
          },
        }));
      },

      setContactDestination(channel, destination) {
        set((s) => ({
          contact:
            channel === 'email'
              ? { ...s.contact, emailAddress: destination }
              : { ...s.contact, phoneNumber: destination },
        }));
      },

      setSessionId(sessionId, sessionUrl) {
        set({ sessionId, ...(sessionUrl !== undefined ? { sessionUrl } : {}) });
      },

      markCancelled(message) {
        // The first end wins: a refused repeat is never reworded.
        if (get().cancelled || get().repeatRefused) return;
        set({ cancelled: { message } });
      },

      markDeclined(refusal, channel) {
        if (get().repeatRefused) return;
        const known = channel ?? declinedChannelForStep(get().currentStep);
        const current = get().declined;
        if (current) {
          if (!current.channel && known) set({ declined: { ...current, channel: known } });
          return;
        }
        set({ declined: { message: refusal.message, reasonCode: refusal.reasonCode, channel: known } });
      },

      markRepeatRefused(refusal) {
        const s = get();
        if (s.cancelled || s.declined || s.repeatRefused) return;
        set({ repeatRefused: { ...refusal } });
      },

      async checkBusiness() {
        return runBusinessCheck(get, set);
      },

      setBusinessManualEntry(on) {
        setManualEntry(get, set, on);
      },

      setBusinessRegion(value) {
        setRegion(get, set, value);
      },

      setBusinessField(key, value) {
        // Any change to WHICH company this is about invalidates the answer we
        // hold, so the check never describes one business while the field names
        // another. Everything the previous register told us about the old
        // company goes with it — only what the REGISTER wrote: an applicant who
        // typed their own address meant it. Clearing it also unblocks the next
        // lookup, whose prefill only ever writes into an empty field, so
        // leftovers were not merely stale, they were suppressing the real
        // answer. Mirrors the web SDK's setDetails.
        const identityChanged =
          key === 'registrationNumber' || key === 'country' || key === 'product';
        set((s) => {
          const business = { ...s.business, [key]: value };
          if (identityChanged) {
            for (const prefilledKey of s.businessCheck.prefilled) {
              if (prefilledKey !== key) (business as Record<string, unknown>)[prefilledKey] = '';
            }
          }
          return { business };
        });
        if (identityChanged) resetBusinessCheck(set);
      },

      applyBusinessPrefill(patch, prefilled) {
        set((s) => ({
          business: { ...s.business, ...patch },
          businessCheck: { ...s.businessCheck, prefilled },
        }));
      },

      setKeyPeople(rows) {
        set((s) => ({ businessApplication: { ...s.businessApplication, keyPeople: rows } }));
      },

      applyDocumentPeople(rows, applied) {
        set((s) => ({
          businessApplication: {
            ...s.businessApplication,
            keyPeople: rows,
            documentPeopleApplied: applied,
          },
        }));
      },

      documentPeopleRead(action) {
        set((s) => ({ businessApplication: documentPeopleReducer(s.businessApplication, action) }));
      },

      setUboUnidentifiable(checked) {
        set((s) => ({
          businessApplication: { ...s.businessApplication, uboUnidentifiable: checked },
        }));
      },

      setBusinessDocument(doc) {
        set((s) => ({
          businessApplication: {
            ...s.businessApplication,
            // One upload per slot: re-uploading replaces rather than appends,
            // so a user who retakes a photo does not submit both.
            documents: [
              ...s.businessApplication.documents.filter((d) => d.type !== doc.type),
              doc,
            ],
          },
        }));
      },

      setSupportingDocument(doc) {
        set((s) => ({
          // One upload per document, like the business slots: re-uploading
          // replaces rather than appends.
          supportingDocuments: [...s.supportingDocuments.filter((d) => d.type !== doc.type), doc],
        }));
      },

      removeSupportingDocument(type) {
        set((s) => ({
          supportingDocuments: s.supportingDocuments.filter((d) => d.type !== type),
        }));
      },

      setBusinessDocuments(docs) {
        set((s) => ({ businessApplication: { ...s.businessApplication, documents: docs } }));
      },

      setBusinessDocumentGroup(index) {
        set({ businessDocumentGroup: index });
      },

      setSupportingDocumentIndex(index) {
        set({ supportingDocumentIndex: index });
      },

      removeBusinessDocument(type) {
        set((s) => ({
          businessApplication: {
            ...s.businessApplication,
            documents: s.businessApplication.documents.filter((d) => d.type !== type),
          },
        }));
      },

      setApplicant(role, name, keyPersonIndex = null) {
        set((s) => ({
          businessApplication: {
            ...s.businessApplication,
            applicantRole: role,
            applicantName: name,
            applicantKeyPersonIndex: keyPersonIndex,
          },
        }));
      },

      setCaptureIntegrity(integrity) {
        set({ captureIntegrity: integrity });
      },

      setLivenessVideoReport(report) {
        const current = get().captureIntegrity;
        if (!current) return;
        set({ captureIntegrity: { liveness: { ...current.liveness, video: report } } });
      },

      setMrzScan(scan, side) {
        set({ mrzScan: scan, mrzScanSide: side ?? null });
      },

      adoptCheckedMrzScan(scan, side) {
        const s = get();
        if (s.mrzScan || !nfcDecision(s).enabled) return;
        set({ mrzScan: scan, mrzScanSide: side ?? null });
      },

      clearMrzScan(retakenSide) {
        const s = get();
        if (!s.mrzScan) return;
        // Only that side is photographed again: a code read off the other
        // side stays. One of unknown side goes, to be safe.
        if (retakenSide && s.mrzScanSide && s.mrzScanSide !== retakenSide) return;
        set({ mrzScan: null, mrzScanSide: null });
      },

      setHolderNationality(code) {
        set({ holderNationality: code });
      },

      setChipData(data) {
        set({ chipData: data, chipSimulated: false });
      },

      setChipSimulated() {
        set({ chipSimulated: true });
      },

      setProofOfAddress(mediaId, docType, fileName) {
        set((s) => ({
          mediaIds: { ...s.mediaIds, proofOfAddress: mediaId },
          poaDocumentType: docType,
          poaFileName: fileName,
        }));
      },

      setPoaDocumentType(docType) {
        if (get().poaDocumentType !== docType) set({ poaDocumentType: docType });
      },

      setPoaCountry(country) {
        if (get().poaCountry !== country) set({ poaCountry: country });
      },

      clearProofOfAddress() {
        set((s) => {
          const { proofOfAddress: _dropped, ...rest } = s.mediaIds;
          return { mediaIds: rest, poaDocumentType: null, poaFileName: null };
        });
      },

      setAddress(address) {
        set({ address });
      },

      setTestOutcome(testOutcome) {
        set({ testOutcome, testOutcomeChosen: true });
      },

      confirmTestResult(outcome) {
        const move = heldMove;
        heldMove = null;
        set({ testOutcome: outcome, testOutcomeChosen: true, testResultAsking: false, testResultChanging: false });
        move?.();
      },
      dismissTestResult() {
        heldMove = null;
        if (get().testResultAsking || get().testResultChanging) set({ testResultAsking: false, testResultChanging: false });
      },
      changeTestResult() {
        // Change mode holds no move: its Continue only saves the pick.
        heldMove = null;
        set({ testResultChanging: true });
      },
      setAddressSandboxOutcome(addressSandboxOutcome) {
        set({ addressSandboxOutcome });
      },

      setAddressPhoto(mediaId) {
        set((s) => {
          if (mediaId) return { mediaIds: { ...s.mediaIds, addressPhoto: mediaId } };
          const { addressPhoto: _dropped, ...rest } = s.mediaIds;
          return { mediaIds: rest };
        });
      },

      setAddressPhotoPreview(uri) {
        set({ addressPhotoPreview: uri });
      },

      markAddressIntroSeen() {
        set({ addressIntroSeen: true });
      },

      setAddressEntranceFraming(framing) {
        if (get().addressEntranceFraming !== framing) set({ addressEntranceFraming: framing });
      },

      ...addressBookActions(set),

      clearAddress() {
        set((s) => {
          const { addressPhoto: _dropped, ...rest } = s.mediaIds;
          return { address: null, mediaIds: rest, addressPhotoPreview: null };
        });
      },

      setDocumentCapturePhase(phase) {
        if (get().documentCapturePhase !== phase) set({ documentCapturePhase: phase });
      },

      setSelfieHandingOver(handingOver) {
        if (get().selfieHandingOver !== handingOver) set({ selfieHandingOver: handingOver });
      },

      setContactChallenge(challenge) {
        const prev = get().contactChallenge;
        // Guarded like the capture phase: the header re-renders off this, and a
        // send that changes nothing should not churn it.
        if (
          prev?.channel === challenge?.channel &&
          prev?.destination === challenge?.destination &&
          prev?.via === challenge?.via &&
          prev?.country === challenge?.country
        ) {
          return;
        }
        set({ contactChallenge: challenge });
      },

      setFlashPaint(paint) {
        set({ flashPaint: paint });
      },
      setLivenessCameraOn(on) {
        if (get().livenessCameraOn !== on) set({ livenessCameraOn: on });
      },
      setImmersiveCapture(immersive) {
        if (get().immersiveCapture !== immersive) set({ immersiveCapture: immersive });
      },

      nextStep() {
        if (holdsForTestResult(() => get().nextStep())) return;
        const next = nextStepAfter(get().currentStep, get());

        // Multi-ID: the run walks the capture leg once PER ID. Intercepted here
        // rather than in each screen because it is one rule — "the applicant
        // finished this check" — and the leg has several exits (a number-only
        // ID leaves from id-input, a document ID from document-capture or the
        // chip read after it).
        const plan = multiIdPlanFor(get());
        if (plan && ID_EVIDENCE_STEPS.has(get().currentStep) && !ID_EVIDENCE_STEPS.has(next)) {
          if (!plan.last) {
            // Another ID to go: commit this one and hand the picker back.
            get().commitMultiIdSlot('id-type');
            emitStepChange('id-type');
            return;
          }
          // The final check: commit it, then carry on to the shared selfie.
          get().commitMultiIdSlot(next);
          emitStepChange(next);
          return;
        }
        // Leaving document capture is the moment the chip step either appears or
        // silently does not. Four independent gates can remove it and a missing
        // step looks the same however it went missing, so say which one.
        if (__DEV__ && get().currentStep === 'document-capture' && next !== 'nfc') {
          const d = nfcDecision(get());
          if (!d.enabled) console.log('[myaza] NFC step skipped:', d.reason);
        }
        if (next !== get().currentStep) {
          // Lowered on every step change: the flag belongs to a live camera, and
          // leaving it raised means re-entering document-capture renders its
          // primer chrome-free for a frame before the effect corrects it. The
          // step that wants it raises it again on mount.
          set({ currentStep: next, immersiveCapture: false, navDirection: 'forward' });
          emitStepChange(next);
        }
      },

      previousStep() {
        // Multi-ID: stepping back from the picker means re-doing the PREVIOUS
        // check, not leaving the flow. The slot is uncommitted so its ID number
        // and captures come back — changing an earlier ID must not mean
        // re-photographing a document that is still perfectly good.
        const slots = get().multiIdSlots;
        // So does Back from a check whose picker was skipped because it had
        // one ID to offer: that picker would only show a list of one.
        if ((get().currentStep === 'id-type' || backSkipsSoleOptionPicker(get())) && slots.length > 0) {
          const last = slots[slots.length - 1]!;
          const def = resolveIdTypeDefinition(
            get().selectedCountry ?? get().config.country ?? '',
            last.idType,
          );
          const step: VerificationStep = def?.requiresDocumentCapture === false ? 'id-input' : 'document-capture';
          get().uncommitMultiIdSlot(step);
          emitStepChange(step);
          return;
        }
        // The business-documents step walks its groups before leaving the step.
        const group = get().businessDocumentGroup;
        if (get().currentStep === 'business-documents' && group !== null && group > 0) {
          set({ businessDocumentGroup: group - 1 });
          return;
        }
        // So do the supporting documents.
        const supporting = get().supportingDocumentIndex;
        if (get().currentStep === 'supporting-documents' && supporting !== null && supporting > 0) {
          set({ supportingDocumentIndex: supporting - 1 });
          return;
        }
        // Multi-ID: Back onto the capture from a step after it reopens the
        // last ID, whose captures were cleared when it was committed.
        const reopen = multiIdReopenStep(get());
        if (reopen) {
          get().uncommitMultiIdSlot(reopen);
          set({ immersiveCapture: false, navDirection: 'back' });
          emitStepChange(reopen);
          return;
        }
        // A finished liveness step is landed on like any other: it opens on
        // its "already taken" screen, never on the camera again.
        const prev = previousStepBefore(get().currentStep, get());
        if (prev !== get().currentStep) {
          set({ currentStep: prev, immersiveCapture: false, navDirection: 'back' });
          emitStepChange(prev);
        }
      },

      goToStep(requested) {
        if (requested !== get().currentStep && holdsForTestResult(() => get().goToStep(requested))) return;
        // A picked saved address replaces the capture steps: anything landing
        // on one goes to the address book step instead (lib/address-book.ts).
        const step = reusedAddressStep(requested, get().addressBookReuse != null);
        // Multi-ID: a jump onto the capture (Go back after a refused document
        // photo) reopens the last ID, whose captures were cleared when it was
        // committed, rather than an empty capture screen.
        const reopen = multiIdJumpReopenStep(get(), step);
        if (reopen) {
          get().uncommitMultiIdSlot(reopen);
          // A refused photo is retaken, so its review is not reopened: Continue
          // there would send the same refused photo again.
          set({ documentPreview: null, immersiveCapture: false, navDirection: 'back' });
          emitStepChange(reopen);
          return;
        }
        if (step !== get().currentStep) {
          set({ currentStep: step });
          emitStepChange(step);
        }
      },

      async submitAsync(onRetry) {
        set({ isLoading: true, error: null });
        // A session that failed at mount is tried once more, so the
        // submission can name it (store/session.ts).
        try {
          await ensureSessionForSubmit(store);
        } catch (err) {
          set({ isLoading: false, error: err instanceof Error ? err.message : storeText(get().config)('result.error.submissionFailed') });
          throw err;
        }
        const before = get();
        // Best-effort and gated on deviceIntelligence (see submissionFingerprint):
        // a fingerprint that fails to collect is a missing signal, never a
        // failed submission. Attestation inside it is bounded to ~5 s.
        //
        // Alongside it, the document recordings still uploading for the stills
        // being submitted are waited for, bounded (SUBMIT_RECORDING_WAIT_MS):
        // a recording that landed after the submission reached the server too
        // late, and a scanned side with no recording goes to manual review.
        // One that is still on its way at the bound is left out; a failed one
        // never fails the submission. Each files its own id as it lands, so
        // the state is read after the wait.
        const [fingerprint] = await Promise.all([
          submissionFingerprint({
            config: before.config,
            api,
            playIntegrityCloudProjectNumber: before.serverConfig.playIntegrityCloudProjectNumber,
          }),
          documentRecordings.settle(submittedDocumentStills(before), SUBMIT_RECORDING_WAIT_MS),
        ]);
        const state = get();
        // The platform's proof over the files a request carries
        // (liveness/signedCapture.ts): the selfie, video and depth frame, and
        // the document photos this app's camera took. Bounded and best-effort
        // like the fingerprint. Made AFTER it, never beside it: on an iPhone
        // both are signed by the one App Attest key, whose counter Core lets
        // only rise, and Core checks the fingerprint's before the capture's.
        // One proof per request: Core lets a challenge serve one verification.
        const signRequest = (draft: VerifyRequest, withFace: boolean): Promise<CaptureProof | undefined> =>
          makeCaptureProof({
            media: (withFace ? captureMediaOf(state.mediaIds, state.uploadSha256) : null) ?? {},
            files: signedFilesOf(requestDocumentMediaIds(draft), state.uploadSha256),
            api,
            platform: OS,
            playIntegrityCloudProjectNumber: state.serverConfig.playIntegrityCloudProjectNumber,
          });
        // A business request carries no selfie: its proof covers its company
        // documents and premises photo; the applicant's own request below
        // carries the face capture and its own proof.
        const business = isBusinessFlow(state.config);
        const captureProof = await signRequest(buildVerifyRequest(state, fingerprint), !business);
        const request = buildVerifyRequest(state, fingerprint, captureProof);
        try {
          const res = await withRetry(() => api.verify(request), { onRetry }).catch(async (err: unknown) => {
            // A scoped key's face check whose bound user token died: a fresh
            // token, a re-mount (which rebinds the session) and one resubmission.
            const externalUserId = state.config.userId ?? state.config.metadata?.['userId'];
            if (!remountFixes(state.config, externalUserId, err)) throw err;
            // Only a resume of this same session rebinds it; a different id
            // means the server started afresh, so the host decides.
            const sessionId = await remountAttemptSession(store);
            if (!sessionId || sessionId !== request.sessionId) throw err;
            return withRetry(() => api.verify(request), { onRetry });
          });
          // Before anything can report: the first report starts when the
          // submitted screen sees this result.
          await keepPresenceToken(state.config, res.presenceToken);
          const result: VerificationSubmissionResult = {
            verificationId: res.verificationId,
            status: 'processing',
          };
          set({
            submissionResult: result,
            isLoading: false,
            // Kept so the submitted screen can hand out the invite links. A
            // retry of the same requestId returns these again, so they
            // survive a re-submit.
            ...(res.applicantKeyPersonId ? { applicantKeyPersonId: res.applicantKeyPersonId } : {}),
            ...(res.keyPeopleInvites ? { keyPeopleInvites: res.keyPeopleInvites } : {}),
          });
          // Applicant KYC: fire-and-forget — the submitted screen shows after
          // the BUSINESS submit; a failed applicant submit only warns (the org
          // can re-invite the applicant from the dashboard). Mirrors the web
          // and Flutter SDKs.
          if (res.applicantKeyPersonId && applicantMediaCaptured(state)) {
            const applicantId = res.applicantKeyPersonId;
            // The fingerprint's attestation challenge was spent by the business
            // submit. The applicant's request carries the selfie and their ID,
            // so a proof of its own over them rides here.
            const applicantFingerprint = withoutAttestation(fingerprint);
            void (async () => {
              const proof = await signRequest(buildApplicantVerifyRequest(state, applicantId, applicantFingerprint), true);
              return withRetry(() => api.verify(buildApplicantVerifyRequest(state, applicantId, applicantFingerprint, proof)));
            })().catch((err) => {
              console.warn(
                '[Verification] Applicant identity submission failed — the organization can re-invite the applicant from the dashboard:',
                err,
              );
            });
          }
          return result;
        } catch (err) {
          set({ isLoading: false, error: err instanceof Error ? err.message : storeText(get().config)('result.error.submissionFailed') });
          throw err;
        }
      },

      reset() {
        // A fresh run waits for none of the last run's recordings.
        documentRecordings.clear();
        // Fresh step journey per session; the explicit record covers a store
        // already sitting on 'consent' (the subscribe below only fires on
        // change, and recordStep dedupes if it fires too).
        resetStepLog();
        // The cached GPS fix and the once-per-verification auto-locate are
        // scoped to ONE verification: an app session spans many opens of the
        // SDK, and a fix taken an hour ago would drop the pin at wherever the
        // phone was then.
        resetCurrentFix();
        resetAutoLocate();
        // Each capture's camera belongs to this run (lib/capture-cameras.ts).
        resetCaptureCameras();
        // The opening step never depends on the fields reset below (only later
        // steps do), so it is safe to read before the write.
        const opening = openingStep(get());
        recordStep(opening, multiIdSlotOf(get()), selectedIdTypeOf(get()));
        set({
          currentStep: opening,
          selectedCountry: null,
          countryAutoPicked: false,
          // Same kept ID as at creation: the narrowed flow has no picker to
          // choose it again.
          selectedIdType: keptIdType(config.resubmit) as VerificationState['selectedIdType'],
          idNumber: null,
          multiIdSlotIndex: 0,
          multiIdSlots: [],
          multiIdHeldSlots: [],
          multiIdDrafts: {},
          documentPreview: null,
          documentCountryHint: null,
          holderNationality: null,
          selfiePreviewUri: null,
          selfieScene: null,
          selfieUpload: IDLE_SELFIE_UPLOAD,
          mediaIds: {},
          uploadSha256: {},
          submissionResult: null,
          documentScanPhase: 'front',
          documentCapturePhase: 'front',
          immersiveCapture: false,
          flashPaint: null,
          livenessCameraOn: false,
          sessionId: null,
          sessionUrl: null,
          cancelled: null,
          declined: null,
          repeatRefused: null,
          businessCheck: { ...EMPTY_BUSINESS_CHECK },
          questionnaireAnswers: {},
          bankAccount: null,
          contact: {},
          contactChallenge: null,
          business: EMPTY_BUSINESS,
          businessApplication: EMPTY_BUSINESS_APPLICATION,
          applicantKeyPersonId: null,
          keyPeopleInvites: [],
          captureIntegrity: null,
          silentFrames: [],
          mrzScan: null,
          mrzScanSide: null,
          chipData: null,
          chipSimulated: false,
          poaDocumentType: null,
          poaFileName: null,
          poaCountry: null,
          address: null,
          addressBookReuse: null,
          addressBookFlow: EMPTY_ADDRESS_BOOK_FLOW,
          addressPhotoPreview: null,
          addressIntroSeen: false,
          businessDocumentGroup: null,
          supportingDocumentIndex: null,
      addressEntranceFraming: false,
      addressSandboxOutcome: null,
      testOutcome: null,
      testOutcomeChosen: false,
      testResultAsking: false,
      testResultChanging: false,
          isLoading: false,
          error: null,
        });
      },
    };
  });

  // Step journey log — records every step the user reaches (the subscription
  // catches ALL currentStep writes, whatever action made them; recordStep
  // collapses consecutive duplicates). Rides the submission as
  // metadata.device.stepLog for the dashboard timeline.
  store.subscribe((s, prev) => {
    if (s.currentStep !== prev.currentStep) {
      recordStep(s.currentStep, multiIdSlotOf(s), selectedIdTypeOf(s));
    }
  });

  // A fresh store IS a fresh session: the runtime provider creates one per
  // modal launch and reset() is NOT part of the open path, so the journey
  // starts here — and the opening step must be recorded explicitly (the
  // subscription above only fires on CHANGE, and a new store already sits on
  // 'consent').
  resetStepLog();
  // The module-level GPS cache and the auto-locate latch are scoped to ONE
  // verification, and this — not reset() — is where a verification begins.
  // Clearing them only in reset() left both alive across modal launches, so a
  // second verification in the same app session dropped its pin wherever the
  // phone had been on the first (possibly hours and a city away) and skipped
  // the automatic locate entirely, since the latch was already spent.
  resetCurrentFix();
  resetAutoLocate();
  // Each capture's camera belongs to this verification (lib/capture-cameras.ts).
  resetCaptureCameras();
  // A workflow that switched the consent screen off opens on its first real
  // step; the literal 'consent' above is only the shape before the config is
  // consulted. Set BEFORE the journey is recorded, so the log opens where the
  // person does.
  const opening = openingStep(store.getState());
  if (opening !== store.getState().currentStep) store.setState({ currentStep: opening });
  recordStep(
    store.getState().currentStep,
    multiIdSlotOf(store.getState()),
    selectedIdTypeOf(store.getState()),
  );

  // The attempt session: minted at launch (a fresh store IS a fresh attempt),
  // with progress written as the user moves. Both best-effort by contract.
  startAttemptSession(store, workflow);
  watchSessionProgress(store);

  return store;
}

// Re-export the flow helpers for tests + screens that need to reason about
// navigation without mutating the store.
