import type { VerificationState, VerificationStore } from './state';
import { EMPTY_BUSINESS_CHECK } from './state';
import { businessCheckProgress, restoredBusinessCheck } from '../config/businessCheckResume';
import { multiIdWireSlots } from '../lib/multi-id';
import { withoutRestoredSelfie } from '../lib/livenessResume';
import { stillOffered } from '../lib/app-country';
import { collectDeviceMetadata } from '../services/deviceMetadata';
import { restoreAddress } from './address';
import { getStepLog, onJourneySaveNeeded } from '../lib/step-log';
import { journeyClient } from '../services/deviceMetadata';
import { emptyKeyPerson, type KeyPersonEntry } from '../config/keyPeople';
import { restoredBusinessDocuments } from '../config/businessDocumentGroups';
import { rememberRestoredMedia, restoredDocumentMediaIds } from '../lib/restoredMedia';
import type { SessionStartResponse } from '../services/api-types';
import type { ResolvedVerificationConfig } from '../types/config';
import type { MountedWorkflow } from '../services/workflowGate';
import { pinnedWorkflowConfig } from '../services/pinnedWorkflow';
import { CAMERA_COLOUR_CHECK_KEY, servedColourCheckOff } from '../lib/camera-colour-switch';
import { TEST_RESULT_PICKER_KEY, restoredTestOutcome, servedTestResultPickerOn } from '../lib/testResult';
import { persistentDeviceId } from '../services/fingerprint-sources';
import { sessionStartFingerprint } from '../services/device-intel/session-start';
import { openingStep } from './derive';
import { cancelledRefusalOf, shouldStopOnSessionStartFailure } from '../lib/session-cancelled';
import { defaultText } from '../i18n/translate';
import { storeText } from './text';
import { repeatRefusalOf } from '../lib/repeat-refusal';
import { startWithMountToken } from '../services/mount-user-token';
import { VerificationApiError } from '../services/api';
import { businessSessionConfig, isBusinessFlow } from '../config/business';
import { hasApplicantVerification } from '../config/businessSteps';
import { bankAccountProgress, bankAccountResumeStep, restoredBankAccount } from '../lib/bankAccountResume';

// ---------------------------------------------------------------------------
// The attempt SESSION: minting at launch, and progress writes as the user moves.
//
// Ported from the web SDK (Verification.tsx beginSession + useSessionProgress),
// with the same contracts:
//
//   Best-effort throughout. Sessions power resumability, the dashboard's live
//   attempt view, session webhooks, and the registry check at selection —
//   verifying is never conditional on one existing, so every failure here is
//   swallowed.
//
//   Untouched progress is never written. The presence of stored progress IS
//   "they started"; a save-on-mount would make every opened flow look started,
//   and the server tells an abandoned first screen from a worked-through form
//   by exactly this absence.
//
//   A remount RESTORES the user to where they were, like web: the resumed
//   session's stored progress hydrates the store (restoreAttemptProgress),
//   so their step, captures and typed data survive an app restart.
// ---------------------------------------------------------------------------

const SAVE_DEBOUNCE_MS = 800;

// Collapses concurrent mints into one request per launch (mirrors the web
// SDK's start-session-once). Dev-mode double-invocation fired /session/start
// twice ~600ms apart; without an externalUserId the server has nothing to
// resume by, so the second call minted a SECOND session — the flow adopted one
// and the orphan sat on the org's list forever as "Not started". Short window
// on purpose: it collapses a double-invoke, never caches sessions, and a
// failure clears immediately so a retry is a real retry.
const inflightStarts = new Map<string, Promise<SessionStartResponse>>();

/** One /session/start per launch: a call while one is out shares it. */
function startOnce(s: ReturnType<VerificationStore['getState']>): Promise<SessionStartResponse> {
  const externalUserId = s.config.userId ?? s.config.metadata?.['userId'];
  const key = `${s.config.apiKey}|${s.config.workflowId ?? ''}|${externalUserId ?? ''}`;
  let start = inflightStarts.get(key);
  if (!start) {
    // The device id is the anonymous-mount resume fallback: without a userId
    // the server has nothing else to find the previous attempt by, and every
    // app relaunch minted a fresh session. Hashed server-side before storage.
    start = mintSession(s, externalUserId);
    inflightStarts.set(key, start);
    start.then(
      () => setTimeout(() => inflightStarts.delete(key), 2000),
      () => inflightStarts.delete(key),
    );
  }
  return start;
}

/**
 * Mint (or resume) the attempt session and remember its id. Fire-and-forget.
 *
 * `workflow` is the version a workflow mount resolved. A session resumed on
 * another version runs its own (services/pinnedWorkflow.ts), because that is
 * the version Core judges the submission by.
 */
export function startAttemptSession(store: VerificationStore, workflow?: MountedWorkflow): void {
  const s = store.getState();
  if (s.sessionId) return;
  void startOnce(s)
    .then((res) => {
      // Switched BEFORE the restore, so the saved position, bank account and
      // country are checked against the steps of the version they were saved on.
      const pinned = workflow ? pinnedWorkflowConfig(workflow, res) : null;
      if (pinned) adoptPinnedConfig(store, pinned);
      adoptServedColourCheck(store, res);
      adoptServedTestResultPicker(store, res);
      store.getState().setSessionId(res.sessionId, res.url ?? null);
      // Resuming: put the user back where they were, exactly as web does.
      // Media references are pruned server-side of anything expired, so a
      // restored capture slot is one whose bytes genuinely still exist.
      if (res.progress) restoreAttemptProgress(store, res.progress);
    })
    .catch((err: unknown) => {
      // Best-effort, except a cancellation or a refused repeat: the server
      // said this attempt may not continue, so the flow stops on its terminal
      // screen rather than walking the applicant through capture steps the
      // server will refuse. A declined session stops it the same way, through
      // the API client's onRefusal.
      if (shouldStopOnSessionStartFailure(err)) {
        const cancelled = cancelledRefusalOf(err, storeText(store.getState().config));
        if (cancelled) store.getState().markCancelled(cancelled.message);
        const repeat = repeatRefusalOf(err);
        if (repeat) store.getState().markRepeatRefused(repeat);
      }
    });
}

/**
 * Run the flow on a resumed session's pinned config. The store keeps its
 * session, entries and server config; only the flow's shape changes. A flow
 * still on its opening screen moves to the pinned version's opening screen,
 * which differs when one version shows consent and the other does not.
 */
export function adoptPinnedConfig(store: VerificationStore, config: ResolvedVerificationConfig): void {
  const before = store.getState();
  const onOpening = before.currentStep === openingStep(before);
  store.setState({ config });
  if (!onOpening) return;
  const opening = openingStep(store.getState());
  if (opening !== store.getState().currentStep) store.setState({ currentStep: opening });
}

/**
 * The platform's camera colour switch from the session's pinned config: a
 * snapshot saying `cameraColourCheck: false` switches the check off for the
 * mount, whether or not the flow itself is switched to that snapshot. The
 * server config keeps it, so it holds over a pinned config's swap and the
 * /config answer (lib/camera-colour-switch.ts).
 */
export function adoptServedColourCheck(store: VerificationStore, res: SessionStartResponse): void {
  if (!servedColourCheckOff(res.configSnapshot?.[CAMERA_COLOUR_CHECK_KEY])) return;
  if (store.getState().serverConfig.cameraColourCheck === false) return;
  store.setState((s) => ({ serverConfig: { ...s.serverConfig, cameraColourCheck: false } }));
}

/**
 * The tester's "Test result" card from the session's pinned config: a
 * snapshot saying `testResultPicker: true` offers it for the mount, kept on
 * the server config like the colour switch (lib/testResult.ts).
 */
export function adoptServedTestResultPicker(store: VerificationStore, res: SessionStartResponse): void {
  if (!servedTestResultPickerOn(res.configSnapshot?.[TEST_RESULT_PICKER_KEY])) return;
  if (store.getState().serverConfig.testResultPicker === true) return;
  store.setState((s) => ({ serverConfig: { ...s.serverConfig, testResultPicker: true } }));
}

/** The text key of what the person reads when a submission cannot go ahead without a session. */
const SESSION_UNAVAILABLE_KEY = 'general.error.sessionUnavailable';

/** That message in English. */
export const SESSION_UNAVAILABLE_MESSAGE = defaultText(SESSION_UNAVAILABLE_KEY);

/**
 * One more try at the attempt session before a submission names it.
 *
 * The session starts when the flow mounts and the flow carries on if that
 * fails (offline at mount, a server error), so a submission could go out with
 * no session: a business application that verifies its applicant is then
 * refused, at the very last step, with words about a session the person never
 * saw (409 `applicant_session_required`). This sets only the id: the person's
 * entries since mount are newer than any stored progress, so nothing is
 * restored. A cancelled or refused-repeat answer is passed on, so the flow
 * ends on its terminal screen. Otherwise, where the flow cannot go on without
 * a session, one that still will not start is said plainly before anything
 * is sent (`session_unavailable`); every other flow submits without one, as
 * before.
 */
export async function ensureSessionForSubmit(store: VerificationStore): Promise<void> {
  const s = store.getState();
  if (s.sessionId) return;
  try {
    const res = await startOnce(s);
    adoptServedColourCheck(store, res);
    adoptServedTestResultPicker(store, res);
    store.getState().setSessionId(res.sessionId, res.url ?? null);
    return;
  } catch (err) {
    if (shouldStopOnSessionStartFailure(err)) throw err;
  }
  if (isBusinessFlow(s.config) && hasApplicantVerification(s.config.business)) {
    throw new VerificationApiError(storeText(s.config)(SESSION_UNAVAILABLE_KEY), 0, 'session_unavailable');
  }
}

/**
 * One /session/start. A face-scope mount with a user-token provider carries a
 * fresh biometric token (services/mount-user-token.ts); everything else is
 * 4.4.0's request.
 */
function mintSession(
  s: ReturnType<VerificationStore['getState']>,
  externalUserId: string | undefined,
  options: { anyScope?: boolean } = {},
): Promise<SessionStartResponse> {
  const businessConfig = businessSessionConfig(s.config);
  return Promise.all([persistentDeviceId(), sessionStartFingerprint(s.config)]).then(([deviceRef, fingerprint]) =>
    startWithMountToken(s.config, externalUserId, (headers) =>
      s.api.startSession(
        {
          externalUserId,
          // A resume needs deviceRef with a publishable key: without it a
          // re-mount mints a new session instead of rebinding this one.
          ...(deviceRef ? { deviceRef } : {}),
          ...(s.config.workflowId ? { workflowId: s.config.workflowId } : {}),
          // What this phone is, sent up front: the dashboard's in-progress row
          // shows Device and Source from the moment the SDK loads, and its
          // quick fingerprint, so a session declined before it submits still
          // has a device report (services/device-intel/session-start.ts).
          device: {
            ...(collectDeviceMetadata() as unknown as Record<string, unknown>),
            ...(fingerprint ? { fingerprint } : {}),
          },
          // KYB without a workflow: the session is started as a business one.
          ...(businessConfig ? { config: businessConfig } : {}),
        },
        headers,
      ),
      options,
    ),
  );
}

/**
 * Mount again with a fresh biometric token, after /verify said the session's
 * bound token is no longer good (403 `user_token_invalid`). A resume, which
 * rebinds the session; never the once-per-launch path above, which returns
 * early once a session exists. The session id the server answered with.
 */
export async function remountAttemptSession(store: VerificationStore): Promise<string | null> {
  const s = store.getState();
  const externalUserId = s.config.userId ?? s.config.metadata?.['userId'];
  try {
    const res = await mintSession(s, externalUserId, { anyScope: true });
    adoptServedColourCheck(store, res);
    adoptServedTestResultPicker(store, res);
    store.getState().setSessionId(res.sessionId, res.url ?? null);
    return res.sessionId;
  } catch {
    return null;
  }
}

/**
 * Hydrate the store from a resumed session's stored progress — the RN mirror
 * of the web reducer's RESTORE_PROGRESS. Only fields the snapshot carries are
 * touched; everything else keeps its launch value, so a partial or old
 * snapshot degrades to restoring less, never to breaking the flow.
 */
export function restoreAttemptProgress(
  store: VerificationStore,
  progress: NonNullable<SessionStartResponse['progress']>,
): void {
  const s = store.getState();
  const d = (progress.data ?? {}) as Record<string, unknown>;
  // A country picked before that this flow no longer offers (the app has since
  // named or locked another: lib/app-country.ts) makes the saved position
  // meaningless: its ID type and captures belong to that country. Start again
  // rather than resume into a country the flow cannot change away from.
  if (typeof d['selectedCountry'] === 'string' && !stillOffered(d['selectedCountry'], s.config)) return;
  // The liveness claim cannot be restored, so the selfie is taken again
  // (lib/livenessResume.ts).
  const capture = withoutRestoredSelfie({
    step: typeof progress.step === 'string' ? progress.step : undefined,
    mediaIds: progress.mediaIds as Record<string, string> | undefined,
  });

  // Validate-and-drop: a snapshot written by an older build must degrade to
  // restoring less, never to breaking the flow.
  const restoredDocs = Array.isArray(d['supportingDocuments'])
    ? (d['supportingDocuments'] as unknown[]).filter(
        (doc): doc is { type: string; mediaId: string; method?: 'drawn' | 'uploaded' } =>
          !!doc &&
          typeof doc === 'object' &&
          typeof (doc as { type?: unknown }).type === 'string' &&
          typeof (doc as { mediaId?: unknown }).mediaId === 'string',
      )
    : null;
  const restoredSlots = restoredMultiIdSlots(d['multiIdSlots']);
  const app = d['businessApplication'] as
    | (Partial<VerificationState['businessApplication']> & { keyPeople?: Array<Record<string, unknown>> })
    | undefined;
  // The bank account restores only while this flow's step still offers its
  // country and it still passes the step's checks; one that cannot sends a
  // person past the step back to it (lib/bankAccountResume.ts).
  const bankAccount = restoredBankAccount(d['bankAccount'], s.config.bankAccount);
  // A register gap or a company typed in by choice, which the details screen
  // and the submission depend on (config/businessCheckResume.ts).
  const businessCheck = restoredBusinessCheck(d['businessCheck']);
  // The terminal step is a RESULT, not a position. A submission that FAILED
  // still writes `submitted` as the last step reached, so resuming there
  // submits again, fails the same way and writes it again: closing the app
  // and reopening lands straight back on the error with no way forward.
  // A resumed session already runs the workflow version it was pinned to
  // (services/pinnedWorkflow.ts), so the steps restored here are the ones Core
  // judges the submission by.
  const resumeStep = bankAccountResumeStep(
    typeof capture.step === 'string' && capture.step !== 'submitted' ? capture.step : undefined,
    { saved: d['bankAccount'], restored: bankAccount, block: s.config.bankAccount, business: isBusinessFlow(s.config) },
  );

  // The uploads that came back carry ids, not bytes: their tiles fetch their
  // pictures from the server, which serves only these (lib/restoredMedia.ts).
  if (s.sessionId) rememberRestoredMedia(s.sessionId, restoredDocumentMediaIds(progress));

  store.setState({
    ...(resumeStep ? { currentStep: resumeStep as VerificationState['currentStep'] } : {}),
    ...(bankAccount ? { bankAccount } : {}),
    ...(capture.mediaIds ? { mediaIds: { ...s.mediaIds, ...capture.mediaIds } } : {}),
    ...(typeof d['selectedCountry'] === 'string'
      ? { selectedCountry: d['selectedCountry'] as string }
      : {}),
    ...(typeof d['selectedIdType'] === 'string'
      ? { selectedIdType: d['selectedIdType'] as VerificationState['selectedIdType'] }
      : {}),
    ...(typeof d['idNumber'] === 'string' ? { idNumber: d['idNumber'] as string } : {}),
    // Multi-ID: the committed IDs and the check the attempt was on, so a run
    // resumed past its IDs still submits them (validate-and-drop, like the rest).
    ...(restoredSlots ? { multiIdSlots: restoredSlots } : {}),
    ...(restoredSlots && typeof d['multiIdSlotIndex'] === 'number' && d['multiIdSlotIndex'] > 0
      ? { multiIdSlotIndex: Math.trunc(d['multiIdSlotIndex'] as number) }
      : {}),
    ...(d['business'] && typeof d['business'] === 'object'
      ? { business: { ...s.business, ...(d['business'] as object) } }
      : {}),
    ...(businessCheck ? { businessCheck: { ...EMPTY_BUSINESS_CHECK, ...businessCheck } } : {}),
    ...(restoredDocs ? { supportingDocuments: restoredDocs } : {}),
    ...(app
      ? {
          businessApplication: {
            ...s.businessApplication,
            ...app,
            // Uploads saved before they named their group still restore, found
            // in their group by their type (config/businessDocumentGroups.ts).
            documents: restoredBusinessDocuments(app.documents) ?? s.businessApplication.documents,
            // A read in flight when the session was saved never answers this
            // app: no spinner for it.
            documentPeopleReading: [],
            // Rows saved BEFORE the sectioned redesign predate `roles`, `title`
            // and `owners`; a restored attempt must not hand the cards a shape
            // they cannot read. Same normalization as web's RESTORE_PROGRESS.
            ...(app.keyPeople
              ? {
                  keyPeople: app.keyPeople.map((row) => ({
                    ...emptyKeyPerson(),
                    ...row,
                    roles:
                      Array.isArray(row['roles']) && (row['roles'] as unknown[]).length > 0
                        ? (row['roles'] as KeyPersonEntry['roles'])
                        : [(row['role'] as KeyPersonEntry['role']) ?? 'director'],
                    title: typeof row['title'] === 'string' ? (row['title'] as string) : '',
                    owners: Array.isArray(row['owners'])
                      ? (row['owners'] as KeyPersonEntry['owners'])
                      : [],
                  })),
                }
              : {}),
          } as VerificationState['businessApplication'],
        }
      : {}),
    ...(d['contact'] && typeof d['contact'] === 'object'
      ? { contact: { ...s.contact, ...(d['contact'] as object) } }
      : {}),
    // The tester's "Test result" pick survives a resume (lib/testResult.ts).
    ...(restoredTestOutcome(d['testOutcome']) ? { testOutcome: restoredTestOutcome(d['testOutcome']) } : {}),
    // ...and so does having answered it, Real result included.
    ...(restoredTestOutcome(d['testOutcome']) || d['testOutcomeChosen'] === true ? { testOutcomeChosen: true } : {}),
    // The pin restores only when it is a real pin — a partial snapshot must
    // degrade to restoring less, never to a shape the step cannot read.
    ...((() => {
      const a = d['address'] as Record<string, unknown> | undefined;
      if (!a || typeof a['lat'] !== 'number' || typeof a['lng'] !== 'number') return {};
      return { address: restoreAddress(a) };
    })()),
    ...(d['questionnaireAnswers'] && typeof d['questionnaireAnswers'] === 'object'
      ? {
          questionnaireAnswers: {
            ...s.questionnaireAnswers,
            ...(d['questionnaireAnswers'] as object),
          },
        }
      : {}),
  });
}

/** The progress snapshot the server stores — mirrors the web SDK's shape, so
 *  the dashboard's attempt page reads both without branching. */
export function progressFromState(s: ReturnType<VerificationStore['getState']>): Record<string, unknown> {
  const mediaIds = Object.fromEntries(
    Object.entries(s.mediaIds ?? {}).filter(([, v]) => typeof v === 'string' && v),
  );
  return {
    step: s.currentStep,
    stepLog: getStepLog(journeyClient()),
    mediaIds,
    data: {
      selectedCountry: s.selectedCountry ?? undefined,
      selectedIdType: s.selectedIdType ?? undefined,
      // Multi-ID: which check the attempt was on and the IDs already committed,
      // as the web SDK saves them. Without these a run resumed after the app
      // closed lost every committed ID and submitted an empty ID type
      // (2026-12-01, resumed at the selfie after a reload).
      multiIdSlotIndex: (s.multiIdSlotIndex ?? 0) > 0 ? s.multiIdSlotIndex : undefined,
      multiIdSlots: s.multiIdSlots?.length ? multiIdWireSlots(s.multiIdSlots) : undefined,
      idNumber: s.idNumber || undefined,
      business: s.business,
      // How the business check settled, when a resume must rebuild it: never
      // the register's record or key people (config/businessCheckResume.ts).
      businessCheck: businessCheckProgress(s.businessCheck),
      businessApplication: s.businessApplication,
      // The uploads without their preview names: a restored attempt shows the
      // slot as uploaded, which is what the mediaId is for.
      supportingDocuments:
        s.supportingDocuments.length > 0
          ? s.supportingDocuments.map((d) => ({
              type: d.type,
              mediaId: d.mediaId,
              ...(d.method ? { method: d.method } : {}),
            }))
          : undefined,
      contact: s.contact,
      questionnaireAnswers: s.questionnaireAnswers,
      address: s.address ?? undefined,
      // The bank account step's entry: what the submission needs, saved like
      // the ID number is (lib/bankAccountResume.ts).
      bankAccount: bankAccountProgress(s.bankAccount),
      // The tester's "Test result" pick, so a resumed session keeps it.
      testOutcome: s.testOutcome ?? undefined,
      testOutcomeChosen: s.testOutcomeChosen ? true : undefined,
    },
  };
}

/**
 * Nothing here needs saving until they move off the opening screen. Judged
 * against the flow's OPENING step ('consent' unless the workflow switched it
 * off, then the first real step), or a consent-less flow would save on mount
 * and every opened link would read "In progress" on the dashboard.
 */
export function isUntouchedProgress(payload: Record<string, unknown>, opening: string = 'consent'): boolean {
  if (payload['step'] !== opening) return false;
  // Something got in the way on the opening screen (Close pressed on consent,
  // the app left): that is the journey drop-off insights needs, so it is saved.
  const events = (payload['stepLog'] as { events?: unknown[] } | null | undefined)?.events;
  if (Array.isArray(events) && events.length > 0) return false;
  return Object.keys((payload['mediaIds'] as object) ?? {}).length === 0;
}

/**
 * Persist progress as the user advances. Debounced, deduped by snapshot, and
 * a no-op until the session exists.
 */
export function watchSessionProgress(store: VerificationStore): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastSaved = '';

  const save = () => {
    const s = store.getState();
    if (!s.sessionId || s.cancelled || s.declined || s.repeatRefused) return;
    const payload = progressFromState(s);
    if (isUntouchedProgress(payload, openingStep(s))) return;
    // The fingerprint leaves out the log's sentAt, which changes on every
    // collect and would make every snapshot look new.
    const log = payload['stepLog'] as { sentAt?: string } | null | undefined;
    const fingerprint = JSON.stringify({ ...payload, stepLog: log ? { ...log, sentAt: undefined } : log });
    if (fingerprint === lastSaved) return;
    lastSaved = fingerprint;
    void s.api.saveProgress(s.sessionId, payload).catch((err: unknown) => {
      // A lost save is swallowed (it costs some re-typing on resume), but a
      // cancellation stops the flow: no later save or submit can succeed.
      // A decline (session_declined) is caught by the API client's
      // onRefusal, which marks the store before this runs.
      const cancelled = cancelledRefusalOf(err, storeText(store.getState().config));
      if (cancelled) store.getState().markCancelled(cancelled.message);
    });
  };

  const unsubscribe = store.subscribe(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(save, SAVE_DEBOUNCE_MS);
  });
  // Something that got in the way (lib/step-log): saved now, not after the
  // debounce, because the person may be leaving. The step log is one per app
  // and each open builds a new store whose watcher is never torn down, so the
  // newest flow takes the listener over: an old store must never save the
  // next session's journey into its own session.
  stopPreviousJourneyListener?.();
  const unlisten = onJourneySaveNeeded(() => {
    if (timer) clearTimeout(timer);
    timer = null;
    save();
  });

  stopPreviousJourneyListener = unlisten;

  return () => {
    unsubscribe();
    unlisten();
    if (stopPreviousJourneyListener === unlisten) stopPreviousJourneyListener = null;
    if (timer) clearTimeout(timer);
  };
}

let stopPreviousJourneyListener: (() => void) | null = null;

/** Saved multi-ID slots that still read as slots, or null. Anything without an
 *  ID type is dropped: a snapshot from an older build restores less, never breaks. */
function restoredMultiIdSlots(raw: unknown): VerificationState['multiIdSlots'] | null {
  if (!Array.isArray(raw)) return null;
  const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
  const slots = raw
    .filter((slot): slot is Record<string, unknown> => !!slot && typeof slot === 'object' && typeof (slot as { idType?: unknown }).idType === 'string')
    .map((slot) => ({
      idType: slot['idType'] as VerificationState['multiIdSlots'][number]['idType'],
      ...(text(slot['idNumber']) ? { idNumber: text(slot['idNumber']) } : {}),
      ...(text(slot['documentFront']) ? { documentFront: text(slot['documentFront']) } : {}),
      ...(text(slot['documentBack']) ? { documentBack: text(slot['documentBack']) } : {}),
      ...(text(slot['documentFrontVideo']) ? { documentFrontVideo: text(slot['documentFrontVideo']) } : {}),
      ...(text(slot['documentBackVideo']) ? { documentBackVideo: text(slot['documentBackVideo']) } : {}),
    }));
  return slots.length > 0 ? slots : null;
}

