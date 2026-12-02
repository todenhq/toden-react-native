import type { ResubmitConfig } from '../lib/resubmit';
import type { VerificationTextsConfig } from './texts';
// ---------------------------------------------------------------------------
// The SDK's public configuration.
//
// The country/ID matrix, the presentation types and the workflow-driven blocks
// live in their own modules (200-line rule) and are re-exported here, so
// `types/config` remains the single import for consumers.
// ---------------------------------------------------------------------------

import type { VerificationSubmission, VerificationError, VerificationResult } from './verification';
import type { IdType, IdTypeForCountry, SupportedCountry } from './id-types';
import type {
  VerificationAppearance,
  VerificationConsentContent,
  VerificationSuccessContent,
  VoiceGuidanceOption,
} from './appearance';
import type { SubjectType, WorkflowBusinessConfig } from './business';
import type {
  EmailVerificationConfig,
  LivenessMode,
  NfcConfig,
  PhoneVerificationConfig,
  ProofOfAddressConfig,
  SupportingDocumentsConfig,
  QuestionnaireConfig,
  WorkflowCountry,
  MultiIdConfig,
  AddressCollectionConfig,
} from './workflow';

export type * from './workflow';
export type * from './appearance';
export type * from './id-types';
export type * from './business';

// ---------------------------------------------------------------------------
// KYC flow steps
// ---------------------------------------------------------------------------

export type VerificationStep =
  | 'consent'
  // Contact-verification OTP steps — right after consent (a cheap pre-filter
  // before capture/registry spend). Present when the workflow enables them.
  | 'email-verification'
  | 'phone-verification'
  | 'country-select'
  | 'id-type'
  | 'id-input'
  | 'document-capture'
  // eMRTD chip read — a real step here, unlike the web SDK where it exists only
  // as a builder-preview screen (Web NFC can't do ISO-DEP).
  | 'nfc'
  // KYB application steps — present only when the workflow configures them.
  | 'business-details'
  | 'business-key-people'
  | 'business-documents'
  | 'applicant-role'
  | 'liveness'
  | 'proof-of-address'
  | 'supporting-documents'
  // The address flow, in order: find it (search) → confirm it (the PIN step,
  // which keeps the original 'address-collection' wire name so older session
  // progress restores cleanly) → show it (entrance photo) → commit it.
  // Picking a saved address from the person's Toden address book (offered
  // only when the organisation has address book reuse on) leads it.
  | 'address-book'
  | 'address-search'
  | 'address-collection'
  | 'address-entrance'
  | 'address-review'
  | 'questionnaire'
  // The bank account the person names, checked against their verified name
  // (config/bankAccount.ts). After the identity and address steps, before the
  // questionnaire.
  | 'bank-account'
  | 'submitted';

// ---------------------------------------------------------------------------
// Client-side SDK config  (Verification.show() / useVerification options)
// ---------------------------------------------------------------------------

/** How flow progress is drawn — see {@link VerificationConfig.progressStyle}. */
export type ProgressStyle = 'steps' | 'bar' | 'none';

export interface VerificationConfig<C extends SupportedCountry = SupportedCountry> extends VerificationTextsConfig {
  /**
   * Bearer token. The key prefix is the single source of truth for the
   * environment — the SDK derives it (and the base URL) automatically:
   * `pk_dev_…` → development, `pk_test_…` → sandbox, `pk_live_…` → production.
   * An unrecognized prefix throws.
   */
  apiKey: string;

  /**
   * Dev-only base-URL override. Only applied for **development** keys
   * (`pk_dev_…`); defaults to a platform-aware localhost (`10.0.2.2:3001` on
   * Android emulators, `localhost:3001` elsewhere). Ignored for sandbox /
   * production keys.
   */
  devUrl?: string;

  /**
   * A published workflow to run (`wf_…`). The flow is resolved BEFORE the SDK
   * mounts and its config wins over the props below — so an org can change the
   * flow's shape in the dashboard builder without a redeploy. Runtime data
   * (`userId`, `userData`, `metadata`, callbacks) always stays yours.
   *
   * A workflow supplies `country`, so it may be omitted alongside this.
   */
  workflowId?: string;

  /**
   * KYB only: the mapped applicant workflow's id (business.applicant.workflowId,
   * resolved server-side). Set by the workflow gate after overlaying its
   * capture template; stamped on the applicant's own submission so the server
   * applies that workflow's gates, pricing and decision graph. Internal —
   * never set this yourself.
   */
  applicantWorkflowId?: string;

  /**
   * Two-letter (ISO-2) country code. Required unless {@link workflowId} is set
   * (the flow carries the country) or {@link subjectType} is `'business'` (the
   * business block carries its own registry country).
   *
   * With a workflow, the workflow's countries win. On a workflow that offers
   * ONE country this prop changes nothing. On a workflow that offers SEVERAL,
   * pass the country your app already knows this person is from: when the
   * workflow offers it, the country picker opens on it, ahead of the
   * workflow's own country and the visitor's location, and
   * {@link lockCountry} removes the picker altogether. A country the workflow
   * does not offer is ignored.
   */
  country?: C;

  /**
   * With {@link country}, on a flow that offers several countries: fix the
   * flow to that country, with no country picker at all. Ignored when no
   * `country` is passed, or when the flow does not offer it (the picker then
   * shows as usual).
   */
  lockCountry?: boolean;

  /**
   * @internal Set by the SDK, never by your code: the offered country your
   * `country` prop named on a multi-country flow, so the country step can mark
   * it and list it first (lib/app-country.ts).
   */
  appCountry?: string;

  /** Subset of ID types to offer. Only types valid for the country are accepted. */
  idTypes?: IdTypeForCountry<C>[];

  /**
   * On a multi-country flow, where the country is picked: the summary row on
   * the ID-type step (`combined`, the default) or a country step of its own
   * (`separate`). See lib/id-selection-layout.ts.
   */
  idSelectionLayout?: import('../lib/id-selection-layout').IdSelectionLayout;

  /**
   * The org's own reference for the person being verified (e.g. your internal
   * user id). It is **not** matched during verification — it becomes
   * `Entity.externalUserId` at the KYC seam, so repeat checks of the same user
   * collapse onto one entity and you can correlate results back to your record.
   * Optional; when omitted the server falls back to the provider record id.
   */
  userId?: string;

  /**
   * With a scoped publishable key: asks your server for a short-lived user
   * token for the signed-in user. Your server mints it with a secret key
   * (`POST /user-tokens/presence` or `POST /user-tokens/biometric`) for the
   * user in ITS OWN session; the SDK passes no user id, only the purpose.
   * Presence tokens let address presence report after the flow. A biometric
   * token is fetched fresh before a face check or face enrolment starts
   * (each start spends one use), held in memory for that flow only and never
   * stored. Omit it with a legacy key: every request is then 4.4.0's.
   */
  getUserToken?: import('../presence/user-token').UserTokenProvider;

  /** Pre-populated user data. Fields provided here won't be collected again. */
  userData?: {
    firstName?: string;
    lastName?: string;
    dateOfBirth?: string;
    /**
     * The business's display name, for `{businessName}` tokens in consent
     * copy on KYB flows. Registration details aren't collected until after
     * consent, so this resolves only when the integrator passes it in —
     * mirroring the web SDK.
     */
    businessName?: string;
    /**
     * The applicant's email, when you already hold it. The email verification
     * step opens filled in with it (the person can change it), and it is
     * submitted so your organisation can have the applicant emailed about a
     * decision, for example once their verification is approved.
     */
    email?: string;
    /**
     * The applicant's phone number in international format (a plus, the country
     * code, then the number, e.g. +2348012345678). The phone verification step
     * opens filled in with it, and the person can change it.
     */
    phone?: string;
  };

  /** Enable the live-selfie capture step. */
  enableSelfie?: boolean;

  /** Enable the document-photo capture step. */
  enableDocumentCapture?: boolean;

  /**
   * Allow picking a document photo from the device gallery as an alternative to
   * the live camera capture. Default `true`. When `false`, the "upload a photo
   * instead" affordances are hidden during normal capture.
   */
  allowDocumentUpload?: boolean;

  /**
   * Allow photographing the document with the live camera. Default `true`.
   * When `false`, the document step never asks for camera access: the
   * applicant chooses a photo of each side from the device instead. At least
   * one of this and `allowDocumentUpload` stays on, so a config that switches
   * both off keeps the camera.
   */
  allowDocumentScan?: boolean;

  /**
   * Show the review screen, with Retake and Continue, after a document scan.
   * Default `true`. When `false`, a scan moves straight on. Uploaded photos
   * always get it, and so does a scan with a problem to fix.
   */
  documentReview?: boolean;

  /**
   * Record sound on the document capture video. Default `false`. Needs the
   * Expo plugin's `microphone: true`, or `NSMicrophoneUsageDescription` and
   * `RECORD_AUDIO` in a bare app. Without them, or if the person refuses, the
   * clip records without sound and the flow continues.
   */
  documentAudio?: boolean;
  /**
   * Record sound on the liveness recording, on the same terms as
   * `documentAudio`. Default `false`.
   */
  livenessAudio?: boolean;

  /** Enable liveness detection during selfie capture. Default `true`. */
  enableLiveness?: boolean;

  /**
   * Which liveness method runs: randomized gestures (default), the screen-
   * reflection flash, both, or `'passive'` (hold still while the clip records;
   * the server's liveness model decides). Workflow-driven.
   */
  livenessMode?: LivenessMode;
  /**
   * KYB success screen: after submitting with key people still to verify,
   * tapping Done offers the session's own web page so the applicant can reach
   * the invite links again after the app closes. Default true.
   */
  keyPeopleLinkRecovery?: boolean;

  /**
   * Show the consent (welcome) screen as the flow's first step. Default true.
   * `false` is for a host app that has already collected the person's
   * consent: the flow then opens straight on its first real step (the contact
   * codes, the country picker, the ID list, the business form, or a scoped
   * flow's own check). Normally set by a workflow. It does not change what
   * the organisation attests to the verification provider.
   */
  consentStep?: boolean;

  /**
   * Silent capture: up to three unposed photos of the applicant, taken during
   * document capture only: on the review, the front camera is opened briefly
   * with no preview (no extra prompt, no sound, no delay), so a reviewer sees
   * who was holding the ID. Default true; only `false` turns it off. Normally
   * set by a workflow. See lib/silentCapture.
   */
  silentCapture?: boolean;

  /** Colours in the flash sequence (2–5, default 4). Flash modes only. */
  flashSequenceLength?: number;

  /**
   * The most failed liveness checks one verification attempt may have (1 to
   * 3). Absent means no limit. Each failed check is reported to the server,
   * the failure panel says how many attempts are left, and at the limit the
   * server declines the session (`session_declined`, reason
   * `liveness_attempts_exceeded`): the flow ends on the declined screen.
   * Normally set by a workflow; the server reads the limit from the published
   * workflow, never from the app. See lib/liveness-attempts.
   */
  maxLivenessAttempts?: number | false;

  /**
   * Light the person's face from the screen while the liveness camera is on:
   * the flow switches to the light theme (the organisation's own light
   * colours) and raises this app's screen brightness to full, then puts both
   * back when the camera closes. Default true; only `false` turns it off.
   * Normally set by a workflow. The flash check's dark pause between colours
   * applies either way. See lib/bright-screen.
   */
  livenessBrightScreen?: boolean;
  /**
   * Gesture guide: on the liveness camera, a face icon pops up in the window,
   * acts out the gesture being asked for once, then goes, coming back only if
   * the person stops responding. The instruction is shown in words either
   * way. On by default; only `false` turns it off. Normally set by a workflow
   * (the builder's "Show each gesture" switch). See
   * screens/liveness/GestureNarrator.
   */
  livenessGestureGuide?: boolean;
  /**
   * Which gestures the liveness camera asks for: `'directions'` asks two to
   * four head directions (turn left, turn right, look up, look down; see
   * `livenessDirectionCount`), picked by Toden for each attempt; `'classic'`
   * asks two or three of nod, turn, blink and smile. Unset is `classic`.
   * Usually configured in the workflow builder, where new workflows start on
   * `directions`.
   */
  livenessGestureSet?: 'directions' | 'classic';
  /**
   * How many head directions the liveness camera asks for with
   * `livenessGestureSet: 'directions'`: 2, 3 or 4. Unset is 3. Every run
   * includes at least one head turn, left or right. Usually configured in the
   * workflow builder.
   */
  livenessDirectionCount?: number;
  /** Show the captured selfie, with Retake and Continue, before moving on.
   *  Off unless `true`; the liveness capture otherwise hands straight over. */
  selfieReview?: boolean;

  /**
   * The biometric scopes' flow options (workflow-driven, or passed here on a
   * prop-configured mount): `selfieReview` shows the captured selfie with
   * Retake and Continue before submitting (off by default on both biometric
   * scopes); `resultDelivery` says where a re-authentication's verdict lands,
   * 'both' (the default: the SDK holds the person on one loading screen until
   * the check settles, and the org's webhook receives it too), 'app' (the
   * same wait, but the server sends no webhook for the check) or 'webhook'
   * (fire-and-forget); `doneButton` (default true) hides the final screen's Done
   * when the host app closes the flow itself from `onResult`. A flow key wins
   * per field. See config/biometricOptions.
   */
  biometric?: import('../config/biometricOptions').BiometricFlowConfig;

  // ── Workflow-driven blocks ────────────────────────────────────────────────
  // Authored in the dashboard's workflow builder, not usually in consumer code.
  // A resolved flow always wins over a prop of the same name.

  /** What this flow verifies. Absent = 'individual' (classic KYC). */
  subjectType?: SubjectType;
  /** Workflow scope — what this flow verifies (absent = full verification).
   *  Only ever set by a resolved workflow config / hosted session snapshot. */
  scope?: import('../lib/scope').WorkflowScope;

  /** KYB registry configuration. Required when `subjectType` is 'business'. */
  business?: WorkflowBusinessConfig;

  /**
   * Multi-region: every country this flow serves. More than one inserts a
   * country-select step between consent and ID type.
   */
  countries?: WorkflowCountry[];

  /** Multi-ID policy: several ID checks in one run, judged by a pass policy.
   *  KYC only — publish rejects it on a KYB workflow. */
  multiId?: MultiIdConfig;

  /** Email OTP possession check, right after consent. */
  emailVerification?: EmailVerificationConfig;

  /** Phone OTP possession check, right after consent / email. */
  phoneVerification?: PhoneVerificationConfig;

  /** Proof-of-address document check, after capture. */
  proofOfAddress?: ProofOfAddressConfig;

  /**
   * Supporting documents: artefacts the org holds ON FILE, which are NOT the
   * identity evidence the verification is decided on. The org names each one
   * and writes the guidance under it; the result of any check never changes
   * the verification's own status.
   */
  supportingDocuments?: SupportingDocumentsConfig;

  /** Address Intelligence: a map-pin smart address (+ optional door photo and
   *  directions), corroborated server-side. KYC AND KYB (premises pin). */
  addressCollection?: AddressCollectionConfig;

  /** Compliance declarations asked just before submission. */
  questionnaire?: QuestionnaireConfig;

  /** The bank account step (config/bankAccount.ts). Set by the workflow. */
  bankAccount?: import('../config/bankAccount').WorkflowBankAccountConfig;

  /**
   * A reviewer sent this attempt back to redo specific steps.
   *
   * Never set by a consumer and never part of a published workflow — it is
   * stamped onto ONE session's config snapshot when somebody clicks "Send back".
   * Absent means the ordinary full flow.
   */
  resubmit?: ResubmitConfig;

  /** eMRTD chip read for chip-capable documents. */
  nfc?: NfcConfig;

  /** Collect device + IP fraud signals. Default `true`. */
  deviceIntelligence?: boolean;

  /** Refuse to run on a desktop/laptop. Default `false`. */
  requireMobileDevice?: boolean;

  /**
   * Spoken liveness instructions (accessibility). `true`/omitted = on,
   * `false` = off, or a {@link VoiceGuidanceConfig}. TTS output only — no
   * microphone is used. Default: on.
   *
   * Unlike the other workflow keys, this prop sits OVER the workflow's value,
   * key by key: `{ voice: 'rory' }` keeps the workflow's `enabled` and
   * `language`, and a bare boolean overrides `enabled` only
   * (config/voiceGuidance.ts).
   */
  voiceGuidance?: VoiceGuidanceOption;

  /** Show a light/dark mode toggle button inside the modal header. Default `true`. */
  showThemeToggle?: boolean;

  /**
   * How progress through the flow is drawn in the header.
   *
   *   • `'steps'` — numbered circles, one per step, connected. Shows
   *     WHICH step you are on and how many there are, and collapses to a window
   *     when they no longer fit.
   *   • `'bar'` (default) — a single thin bar pinned to the bottom edge of the header.
   *     Quieter, and unaffected by step count, so it suits long flows and hosts
   *     who would rather the chrome said less.
   *   • `'none'` — no progress in the header at all. For hosts whose own
   *     surface already communicates progress, or short flows where a
   *     step count is more noise than reassurance. The header keeps its
   *     brand row and controls; only the progress element is dropped.
   *
   * `'steps'` and `'bar'` convey the same fraction; the choice is how much room
   * it takes. `'none'` opts out of conveying it here.
   */
  progressStyle?: ProgressStyle;

  /**
   * Hide the close (X) button and block all user-initiated dismissal of the
   * sheet — the X button, Android hardware back, and the iOS swipe-down drag.
   * When `true`, the flow can only be closed programmatically via the `close()`
   * returned by {@link useVerification}. Default `false`. The terminal "Submitted"
   * step is already non-dismissible regardless of this flag.
   */
  disableClose?: boolean;

  /** Visual customisation. */
  appearance?: VerificationAppearance;

  /** Override the consent (welcome) screen copy. */
  consent?: VerificationConsentContent;

  /** Override the success (submitted) screen copy. */
  success?: VerificationSuccessContent;

  /**
   * Arbitrary, free-form metadata forwarded verbatim with every verification
   * request. Nothing here is required or interpreted by the SDK/server — use
   * {@link userId} for the user reference, not a `userId` key in here.
   */
  metadata?: Record<string, string>;

  // Callbacks
  onStart?: () => void;
  onStepChange?: (step: VerificationStep) => void;
  /**
   * Fires immediately after the user submits. The submission is always
   * status: 'processing' — results arrive async via webhook.
   */
  onSubmit?: (submission: VerificationSubmission) => void;
  /**
   * Fires once with the verdict when the flow WAITS for it in-app (a
   * biometric re-authentication on `resultDelivery: 'both'`, the default, or 'app').
   * Never fires on a fire-and-forget flow, and never on a wait that timed out:
   * the webhook stays the record either way. Carries state and reason only,
   * never result data.
   */
  onResult?: (result: VerificationResult) => void;
  onClose?: () => void;
  /**
   * Fires for technical errors only. Receives a {@link VerificationError} carrying a
   * typed `code`. Verification *outcomes* never come through here.
   */
  onError?: (error: VerificationError) => void;
}

/**
 * The config the FLOW runs on, as opposed to the config a consumer writes.
 *
 * `country` is optional on the public surface because a `workflowId` supplies
 * it — but by the time anything mounts, the workflow gate has resolved one, and
 * every screen from ID-type onward needs it. Making that guarantee a type keeps
 * the "is it there yet?" question at the single place that answers it (the
 * gate) instead of in every screen.
 */
export type ResolvedVerificationConfig<C extends SupportedCountry = SupportedCountry> = Omit<
  VerificationConfig<C>,
  'country'
> & { country: C };

// ---------------------------------------------------------------------------
// useVerification() hook return type
// ---------------------------------------------------------------------------

export interface UseVerificationReturn {
  open: () => void;
  close: () => void;
  isOpen: boolean;
  currentStep: VerificationStep | null;
}
