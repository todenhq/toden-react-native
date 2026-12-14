// ---------------------------------------------------------------------------
// The HTTP contract: every request and response shape the SDK exchanges with
// the server.
//
// Split from api.ts (200-line rule) so the client and the contract can be read
// separately — and so a module that only needs a type does not pull in the
// fetch/blob machinery. The server is the source of truth for all of it; these
// are declarations, never validation.
// ---------------------------------------------------------------------------

// The /verify request is large enough to live on its own; re-exported so this
// module remains the single view of the contract.
export type * from './api-verify-types';

/** Media kinds the SDK can upload — document/selfie photos plus best-effort videos. */
export type MediaUploadType =
  | 'document_front'
  | 'document_back'
  | 'selfie'
  | 'document_front_video'
  | 'document_back_video'
  | 'liveness_video'
  // One depth frame from the iPhone's Face ID camera: a 16-bit greyscale PNG
  // of millimetres (liveness/depthFrame.ts).
  | 'liveness_depth'
  // The two kinds that accept a PDF — a proof of address is usually a
  // downloaded statement, and company paperwork is almost always a scan.
  | 'proof_of_address'
  | 'business_document'
  // Artefacts held on file, named by the organisation — not the
  // identity evidence the verification is decided on. Images + PDF.
  | 'supporting_document'
  // Address Intelligence door / premises photo (image only).
  | 'address_photo'
  // An unposed front-camera frame from document capture (JPEG; lib/silentCapture).
  | 'silent_capture';

/**
 * A file to upload, in React Native's multipart shape. `uri` points at a
 * local file (camera capture / gallery pick); `name`/`type` populate the
 * multipart part's filename + Content-Type.
 */
export interface UploadFile {
  uri: string;
  name?: string;
  /** Raw mime type (codec params are stripped before sending). */
  type?: string;
}

/**
 * How a document's bytes came to be, sent with the upload as `capture`:
 * `camera` for a photo the SDK's own live camera took (cropped or re-encoded
 * after, still a camera photo), `upload` for a file the person picked. Only
 * documents carry it; a selfie, recording or signature never does.
 */
export type UploadCapture = 'camera' | 'upload';

/** Extra settings for one upload. */
export interface UploadOptions {
  /** Hard size ceiling: a bigger file is refused here, never sent (best-effort videos). */
  maxBytes?: number;
  capture?: UploadCapture;
  /**
   * The readable name of the camera that took this capture, sent as `camera`.
   * Absent, the camera last opened for this kind of capture is named
   * (lib/capture-cameras.ts); never sent for a file, a sample or a signature.
   */
  camera?: string;
  /**
   * Sandbox only: the server's sample document picked in place of a capture
   * (lib/sampleDocuments.ts). Nothing is sent: the server stores its own copy.
   * A file remembered as a sample is sent this way without it.
   */
  sampleId?: string;
  /**
   * The original file's own details (lib/file-metadata), sent as
   * `fileMetadata`. Absent, those remembered for the file are sent, or a
   * camera still's or PDF's own; null sends none.
   */
  fileMetadata?: import('../lib/file-metadata').FileMetadataValues | null;
}

/** One of the server's Sandbox sample documents (`GET /api/v1/sample-documents`). */
export interface SampleDocument {
  id: string;
  kind: 'id_front' | 'id_back' | 'passport' | 'proof_of_address' | 'supporting_document' | 'business_document';
  label: string;
  mediaTypes: MediaUploadType[];
  /**
   * The specific documents it is, by the keys an input asks with (a proof of
   * address kind, a supporting document's key). Absent from an older server,
   * which then offers no sample for an input that names its document.
   */
  documents?: string[];
  /** On an ID card front: the id of the same card's back. Absent from an older server. */
  backId?: string;
  imageUrl: string;
  width: number;
  height: number;
}

export interface UploadResponse {
  mediaId: string;
}

/**
 * A restored upload's picture (`GET /session/:id/media/:mediaId`): a photo as
 * a data URI, or a PDF, which is drawn as the PDF page and needs no bytes.
 */
export interface SessionMediaPreview {
  uri: string;
  isPdf: boolean;
}

/** Which side of a document a capture check is about. */
export type DocumentCaptureSide = 'front' | 'back';

/**
 * Ask whether an uploaded document photo will be readable, using the same
 * detectors the server later decides the verification with.
 */
export interface DocumentCaptureCheckRequest {
  mediaId: string;
  side: DocumentCaptureSide;
  country: string;
  idType: string;
  /** The workflow the submission will carry, when it carries one. */
  workflowId?: string;
  /** The attempt session from /session/start, when the flow has one. */
  sessionId?: string;
  /**
   * The back side's check only: the mediaId the front was uploaded as, so the
   * server reads both sides of the document together (the front uploads first).
   */
  frontMediaId?: string;
}

/**
 * `false` = looked and found nothing (ask for a retake); `true` = fine;
 * `null` = not applicable, or the server could not look (treat as fine).
 */
/** Body of `POST /api/v1/selfie-capture/check`: the selfie just uploaded. */
export interface SelfieCaptureCheckRequest {
  mediaId: string;
  sessionId?: string;
}

/** Whether the face comparison can read the selfie: `false` asks for a retake, `null` was not checked. */
export interface SelfieCaptureCheckResponse {
  face: boolean | null;
  usable: boolean | null;
  problem: 'no_face' | 'blurry' | 'dark' | 'small' | null;
  /**
   * Whether the selfie has colour: false for a black and white (infrared)
   * picture. Add-only (2026-12-09); absent from older servers.
   */
  colour?: boolean | null;
  /**
   * Why it cannot be used: one of the `problem` kinds, or `no_colour`, which
   * outranks them (`problem` then says `dark`, for SDKs that do not read this).
   * Add-only (2026-12-09); absent from older servers.
   */
  reason?: 'no_face' | 'blurry' | 'dark' | 'small' | 'no_colour' | null;
}

export interface DocumentCaptureCheckResponse {
  side: DocumentCaptureSide;
  face: boolean | null;
  barcode: boolean | null;
  /** The whole document is in the photo. Absent from servers before 2026-11-09. */
  complete?: boolean | null;
  /** Sharp enough to read: false when it is too blurry and must be taken again (2026-12-08). Absent from older servers. */
  sharp?: boolean | null;
  /**
   * `false` = the document's machine-readable zone, read with every check
   * digit valid, names another issuing country than the one picked (the
   * verification would decline it). `true` / `null` = fine / could not tell.
   * Absent from servers before 2026-11-27.
   */
  country?: boolean | null;
  /**
   * The ISO-2 country the document names as its issuer, sent ONLY with
   * `country: false` (servers from 2026-12-01). The server keeps the reading,
   * so a switch to this country reuses it at no cost and needs no re-scan.
   */
  issuingCountry?: string | null;
  /**
   * What unlocks the document's chip, read from its zone with every check
   * digit valid (servers from 2026-12-01): the number without '<' fillers and
   * the dates as YYMMDD. Sent only for a chip-capable ID on a workflow whose
   * chip step is on, so the chip step need not ask for the photo page again.
   */
  chipAccess?: DocumentChipAccess | null;
  /**
   * The holder's nationality (ISO-2), sent only where the document names one
   * other than its own country, such as a residence card (servers from
   * 2026-12-08). The liveness voice speaks that accent. Personal data: never
   * logged or saved.
   */
  nationality?: string | null;
}

/** The chip's access key as the document's zone prints it. Personal data: never logged or saved. */
export interface DocumentChipAccess {
  documentNumber: string;
  /** YYMMDD. */
  dateOfBirth: string;
  /** YYMMDD. */
  dateOfExpiry: string;
}

export interface KeyPersonInvite {
  keyPersonId: string;
  name: string;
  inviteUrl: string;
}

/**
 * The one status vocabulary, shared by `GET /api/v1/status/:id`, the
 * secret-key result route and every verification webhook.
 *
 * `status` is what happened; `checkStatus` beside it is what the CHECKS found.
 * They differ when a person overrode the automated result, which is the case
 * worth being able to see: `approved` with `checkStatus: 'failed'` means
 * somebody accepted the applicant despite a failed check, and the reason says
 * what they accepted them despite.
 */
export type SessionStatus =
  | 'not_started'
    | 'in_progress'
    | 'processing'
    | 'in_review'
    | 'awaiting_resubmission'
    | 'approved'
    | 'declined'
    | 'abandoned'
    | 'expired'
    // The organisation cancelled the session; terminal until uncancelled.
    | 'cancelled'
    | 'error';

export interface VerifyResponse {
  verificationId: string;
  /** Always `processing`: accepted, checks running. */
  status: 'processing';
  /**
   * KYB with applicant verification: the KeyPerson row the applicant's OWN
   * identity check must link back to, via `metadata.userId` on a second,
   * ordinary individual submission.
   */
  applicantKeyPersonId?: string;
  /** Per-person hosted-KYC links to hand to the people the applicant listed. */
  keyPeopleInvites?: KeyPersonInvite[];
  /** Only when the submission captured an address. Sent with presence reports. */
  presenceToken?: string;
}

/**
 * Minimal, publishable-safe status from `GET /api/v1/status/:id` — no PII,
 * scores, or result data; only the lifecycle state and an org-safe reason.
 */
export interface VerificationStatusResponse {
  verificationId: string;
  status: SessionStatus;
  /** What the CHECKS found, unchanged by any later decision. */
  checkStatus?: 'pending' | 'verified' | 'failed' | 'not_found' | 'error';
  reason?: string | null;
  reasonCode?: string | null;
  createdAt: string;
  completedAt?: string;
}

export interface SdkConfigIdType {
  country: string;
  idType: string;
  /**
   * Whether this document carries a readable eMRTD chip. Catalogue-driven
   * server-side and intrinsic to the ID (not org-gated), so it is the
   * authoritative answer to "should the chip step be offered".
   */
  supportsNfc?: boolean;
  /**
   * Display metadata the server sends per pair. Load-bearing for Global
   * Documents: the SDK's curated table only covers the five gov-DB countries,
   * so for any of the other ~235 these fields ARE the definition. Dropping
   * them (as this type used to) left those countries with an empty ID list.
   */
  label?: string;
  requiresDocumentCapture?: boolean;
  scanSides?: string;
  features: {
    documentVerification: boolean;
    livenessCheck: boolean;
    govDbCheck: boolean;
  };
}

/** Org branding configured server-side, returned with the SDK config. */
export interface SdkConfigBranding {
  logo?: string;
  companyName?: string;
  primaryColor?: string;
  trustAttribution?: import('../lib/trust-attribution').SdkTrustAttribution; // absent = Toden
}

export interface SdkConfigResponse {
  environment: 'DEVELOPMENT' | 'SANDBOX' | 'PRODUCTION';
  idTypes: SdkConfigIdType[];
  branding?: SdkConfigBranding;
  /**
   * The visitor's country, resolved from their IP.
   *
   * A GUESS and only ever a DEFAULT — nothing branches on it and it never
   * reaches a verification. Deliberately not evidence: device intelligence
   * carries the same lookup as a RISK signal, and the two must not be confused.
   */
  geoCountry?: string | null;
  /** Whether the platform has a forward-search backend. Gates the whole
   *  address-search step; absent means no search screen, never an error. */
  addressSearch?: boolean;
  /** Which backend: 'autocomplete' (Places, as-you-type) or 'basic'
   *  (explicit submit). Absent when addressSearch is false. */
  addressSearchMode?: 'autocomplete' | 'basic';
  /**
   * The framed Google-map picker page (OUR hosted /embed/map + a signed APP
   * grant), for a WebView. Absent when the platform holds no Maps key — the
   * built-in OSM picker is the fallback every map failure degrades to.
   */
  mapsFrameUrl?: string | null;
  /** The Toden address book on this organisation: `save` offers the box that
   *  saves the confirmed address to the person's own book, `reuse` the step
   *  that lets them pick one they saved before. */
  addressBook?: { save: boolean; reuse: boolean };
  /** Device Intelligence attestation settings (see DeviceAttestationConfig). */
  deviceAttestation?: DeviceAttestationConfig;
  /**
   * False when the platform switched the camera colour check off for this
   * organisation; absent while it is on (lib/camera-colour-switch.ts).
   * Add-only (2026-12-09).
   */
  cameraColourCheck?: boolean;
  /**
   * True when the tester's "Test result" card is offered: the platform switch
   * is on and the environment is Sandbox or Development (lib/testResult.ts).
   * Absent otherwise. Add-only (2026-12-11).
   */
  testResultPicker?: boolean;
}

/**
 * What the server tells the SDK about platform attestation. A null project
 * number means the platform has no Play Integrity project, and the Android
 * attestation step is skipped (App Attest needs nothing from here).
 */
export interface DeviceAttestationConfig {
  playIntegrityCloudProjectNumber?: string | null;
}

/** `POST /api/v1/device/challenge`. `challenge` is base64 of 32 bytes. */
export interface DeviceChallengeResponse {
  challengeId: string;
  challenge: string;
  expiresAt: string;
  /** iOS: true when the server needs a fresh App Attest attestation (no
   *  keyId sent, or one it does not know); otherwise an assertion. */
  attest?: boolean;
}

// ── Address search / reverse geocoding ──────────────────────────────────────
//
// Every one of these may fail, and every failure degrades to "place the pin by
// hand" — never to a blocked flow. Shapes mirror the web SDK's services/api.ts.

/** The pin's address broken down — what the details sheet displays as rows. */
export interface AddressParts {
  street?: string | null;
  area?: string | null;
  city?: string | null;
  state?: string | null;
  postcode?: string | null;
  /**
   * ISO-2 of the pin's OWN country, from the geocoder. On the address scope
   * the declared country follows it (lib/country-adoption.ts); it is never a
   * row in the sheet, which shows the country the flow declared.
   */
  country?: string | null;
}

export interface AddressReverseResult {
  line: string | null;
  road: string | null;
  parts?: AddressParts | null;
}

/** One candidate from the basic (explicit-submit) forward search. */
export interface AddressSearchHit {
  label: string;
  lat: number;
  lng: number;
  houseNumber: string | null;
  road: string | null;
  /** ISO-2 of the hit's own country (the declaration derives from it). */
  country?: string | null;
}

/** One Places autocomplete suggestion. */
export interface PlaceSuggestion {
  placeId: string;
  mainText: string;
  secondaryText: string;
}

/** A picked suggestion, resolved to coordinates + structured pieces. */
export interface ResolvedPlace {
  lat: number;
  lng: number;
  houseNumber: string | null;
  road: string | null;
  formatted: string | null;
  area?: string | null;
  city?: string | null;
  state?: string | null;
  postcode?: string | null;
  /**
   * ISO-2 of the picked address's own country — the declaration derives from
   * it on the address scope (a pick is the applicant's own statement).
   */
  country?: string | null;
}

/**
 * The template half of a resolved workflow — exactly the keys a published flow
 * may set. Loosely typed on purpose: the server is the contract, and an unknown
 * key added there must not make an older SDK fail to parse. `mergeWorkflowConfig`
 * only reads the keys it knows.
 *
 * One key here is the platform's, not the flow's: `cameraColourCheck: false`
 * when the platform switched the camera colour check off (absent while on). It
 * is read into the server config (lib/camera-colour-switch.ts), never merged.
 */
export type WorkflowConfigPayload = Record<string, unknown>;

/**
 * A KYB workflow's mapped APPLICANT workflow (business.applicant.workflowId),
 * resolved server-side: the individual workflow whose capture template
 * overlays the applicant's own KYC leg, and whose id is stamped on that
 * submission.
 */
export interface ApplicantWorkflowPayload {
  id: string;
  name: string;
  version: number;
  config: WorkflowConfigPayload;
}

/** Response from `GET /api/v1/workflows/:workflowId` — one round trip hydrates
 *  the SDK, so `/config` is skipped entirely. */
export interface WorkflowResolutionResponse {
  workflow: { id: string; name: string; version: number };
  config: WorkflowConfigPayload;
  environment: 'DEVELOPMENT' | 'SANDBOX' | 'PRODUCTION';
  /** Org allowlist + per-ID feature flags (same shape as /config). */
  idTypes: SdkConfigIdType[];
  branding?: SdkConfigBranding;
  /**
   * The visitor's country, resolved from their IP.
   *
   * A GUESS and only ever a DEFAULT — nothing branches on it and it never
   * reaches a verification. Deliberately not evidence: device intelligence
   * carries the same lookup as a RISK signal, and the two must not be confused.
   */
  geoCountry?: string | null;
  /**
   * The address-search availability flags, when the resolution route carries
   * them.
   *
   * A `workflowId` mount skips `/config` entirely, so these are the only route
   * by which such a mount could learn a search backend exists. The server does
   * not serve them here yet (only `/config` and the hosted bootstrap do), which
   * is why they degrade to "no search screen" rather than an error.
   */
  addressSearch?: boolean;
  addressSearchMode?: 'autocomplete' | 'basic';
  /** The framed Google-map picker page, when the route carries one (see
   *  SdkConfigResponse.mapsFrameUrl). */
  mapsFrameUrl?: string | null;
  /** The Toden address book on this organisation: `save` offers the box that
   *  saves the confirmed address to the person's own book, `reuse` the step
   *  that lets them pick one they saved before. */
  addressBook?: { save: boolean; reuse: boolean };
  /** Device Intelligence attestation settings (same as /config). */
  deviceAttestation?: DeviceAttestationConfig;
  /** KYB only: the mapped applicant workflow, when configured and resolvable. */
  applicantWorkflow?: ApplicantWorkflowPayload | null;
}

/** POST /address-book/code: the same answer whether or not the email has a book. */
export interface AddressBookLookupResponse {
  recognised: boolean;
}

export interface AddressBookCodeResponse {
  challengeId: string;
  expiresInMinutes: number;
}

/** POST /address-book/addresses: the saved addresses (street and area only)
 *  and the one-time grant the submission spends. */
export interface AddressBookAddressesResponse {
  grant: string;
  expiresAt: string;
  addresses: import('../lib/address-book').SavedAddress[];
}

export interface ContactSendResponse {
  challengeId: string;
  expiresAt: string;
  deliveryChannel: string;
  /** The length of the code actually sent. Older servers leave it out. */
  codeLength?: number;
}

export interface ContactCheckResponse {
  verified: boolean;
  /** Single-use proof submitted with /verify as `contact.emailToken`/`phoneToken`. */
  token: string;
}

/**
 * A server-issued Active-Authentication challenge. `challenge` is base64 of the
 * 8 bytes handed to the chip; `challengeId` is what rides the submission so the
 * server can spend it (single-use — a replayed one is refused).
 */
export interface NfcChallengeResponse {
  challengeId: string;
  challenge: string;
  expiresAt: string;
}

export interface HealthResponse {
  status: string;
}

// The mime types the server accepts (must mirror the server's upload allowlist).

/** `POST /session/start` — mint (or resume) an attempt session. */
export interface SessionStartResponse {
  sessionId: string;
  expiresAt: string;
  resumed: boolean;
  /** The session's own hosted web page. After a KYB submission it is the
   *  rehydrated success screen with every key person's invite link — the
   *  applicant's way back to those links once the app closes. */
  url?: string;
  /** Where the user got to, when resuming. Media references are already
   *  pruned server-side of anything that has since expired. */
  progress?: {
    step?: string;
    mediaIds?: Record<string, string>;
    data?: Record<string, unknown>;
  };
  /**
   * The config the session is pinned to, shaped exactly like `config` from
   * `GET /workflows/:id`. Core judges the submission by this, not by the
   * workflow's current version. Older servers leave it out.
   */
  configSnapshot?: WorkflowConfigPayload;
  /** The published version `configSnapshot` is; null for a prop-configured
   *  mount or a session from before versions were recorded. */
  workflowVersion?: number | null;
  /** The applicant workflow pinned to the session; null means none. */
  applicantWorkflow?: ApplicantWorkflowPayload | null;
}

/** One person a submitted KYB application is still waiting on (the server's
 *  reconciled view — registry discovery can add people the applicant never
 *  listed, so this list supersedes the submit-time invites). */
export interface AwaitingPersonPayload {
  id: string;
  name: string;
  role: string;
  ownershipPct: number | null;
  /** ISO-2, or null when the register gave free text no flag matches. */
  country: string | null;
  status: 'verified' | 'failed' | 'submitted' | 'pending' | 'not_needed';
  /** Null once their check is done, or when they never needed one. */
  inviteUrl: string | null;
  isApplicant: boolean;
  /** A company completes a KYB application, not a KYC - the list labels it so. */
  isCorporate?: boolean;
  /** Added from the company's own documents, not listed by the applicant. */
  foundInDocuments?: boolean;
}

/** `GET /session/:sessionId/summary` — a submitted session, rebuilt server-side. */
export interface SessionSummaryResponse {
  status: 'completed';
  /** False while registry discovery is still reconciling the people list. */
  keyPeopleSettled?: boolean;
  /**
   * Shareholders from the register are still on their way: they join
   * `keyPeople`, with invite links, when they arrive. Absent on an older server.
   */
  keyPeopleOwnershipPending?: boolean;
  keyPeople: AwaitingPersonPayload[];
}

/** One officer as the register names them — the key-people prefill's input. */
export interface RegistryOfficer {
  name: string | null;
  designation: string | null;
  /** Everything else the register said about them (older servers omit these). */
  roles?: string[] | null;
  ownershipPct?: number | null;
  email?: string | null;
  isCorporate?: boolean | null;
  registrationNumber?: string | null;
}

/** What the register holds about a company, when it answered. Everything is
 *  nullable because no register answers all of it for every company. */
export interface BusinessCompanyRecord {
  name: string | null;
  registrationNumber: string;
  registrationDate: string | null;
  typeOfEntity: string | null;
  companyStatus: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
  taxId: string | null;
  vatNumber: string | null;
  natureOfBusiness: string | null;
  city: string | null;
  state: string | null;
}

/** `POST /business/select` — the paid registry check at selection. */
export interface BusinessSelectResponse {
  checked: boolean;
  /** Why the pre-flight did not run (`checked: false`) — the submit-time lookup
   *  still happens, so this is informational, never an error. */
  reason?: string;
  found?: boolean;
  charged?: boolean;
  business?:
    | (BusinessCompanyRecord & {
        keyPeople: RegistryOfficer[];
        /** The register has not sent the shareholders yet; absent on an older server. */
        ownershipPending?: boolean;
      })
    | null;
  /**
   * Only on `found: false` in a KYB flow: the company details the applicant
   * types in instead (company-details field keys, plus `registrationName`).
   * The flow then continues (config/businessRegisterGap.ts). Absent on an
   * older server.
   */
  registerGap?: { requiredFields: string[] };
}

/** One candidate from the FREE name search — picking one is what runs the paid check. */
export interface BusinessSearchHit {
  name: string;
  registrationNumber: string;
  status?: string;
}

/** `GET /business/search` — find a business by name. */
export interface BusinessSearchResponse {
  results: BusinessSearchHit[];
  /** Which source answered; a degraded fallback names itself here. */
  source: string;
  /** USD decimal string the org was charged, or null. Not for the applicant. */
  charged?: string | null;
}

/** `GET /business/regions` — the registry regions of a split register. */
export interface BusinessRegionsResponse {
  regions: { code: string; name: string }[];
}

/** `GET /business/company-types`: the register country's company types, in
 *  their own local names (config/companyTypes.ts). */
export interface BusinessCompanyTypesResponse {
  companyTypes: string[];
}
