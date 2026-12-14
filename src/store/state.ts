import type { FlashHole } from '../components/flashHoleGeometry';
// ---------------------------------------------------------------------------
// The flow's state shapes.
//
// Split from verificationStore.ts (200-line rule). These are pure type declarations plus
// their empty values — no store, no actions — so any module can describe the
// state without importing the store and its whole dependency graph.
// ---------------------------------------------------------------------------

import type { StoreApi } from 'zustand/vanilla';

import type { BusinessCompanyRecord, VerificationApi, KeyPersonInvite, RegistryOfficer } from '../services/api';
import type { IdType, VerificationStep, ResolvedVerificationConfig } from '../types/config';
import type { PoaDocumentType } from '../types/workflow';
import type { ApplicantRole } from '../types/business';
import type { RegisterGapField } from '../config/businessRegisterGap';
import type { QuestionnaireAnswers } from '../config/questionnaire';
import type { ContactChallenge } from '../config/contact';
import type { QuestionnaireAnswerValue } from '../types/workflow';
import type { KeyPersonEntry } from '../config/keyPeople';
import type { DocumentPeopleAction } from '../config/documentPeople';
import type { ServerConfigState } from './serverConfig';
import type { CaptureIntegrity, LivenessVideoReport } from '../liveness/integritySignals';
import type { MrzScan } from '../mrz/parse';
import type { DocumentCaptureSide } from '../services/api-types';
import type { EmrtdReadResult } from '../emrtd';
import type { SelfieUploadState } from '../lib/selfie-upload-wait';
import type { SelfieScene } from '../lib/selfie-review';
import type { SilentCaptureFrame, SilentCaptureMoment } from '../lib/silentCapture';
import type { AddressBookReuse, AddressBookSaveChoice } from '../lib/address-book';
import type { AddressBookFlowState } from './addressBook';
import type { DeclinedChannel, DeclinedSession } from '../lib/session-declined';
import type { RepeatRefusal } from '../lib/repeat-refusal';
import type { DocumentCapturePreview } from '../lib/documentCapturePreview';
import type { TestOutcome } from '../lib/testResult';

export interface VerificationMediaIds {
  /** Proof-of-address document (image or PDF). */
  proofOfAddress?: string;
  /** Address Intelligence door photo (image only). */
  addressPhoto?: string;
  documentFront?: string;
  documentBack?: string;
  selfie?: string;
  documentFrontVideo?: string;
  documentBackVideo?: string;
  livenessVideo?: string;
  /** The selfie's depth frame from the iPhone's Face ID camera (liveness/depthFrame.ts). */
  livenessDepth?: string;
}

export interface VerificationSubmissionResult {
  verificationId: string;
  status: 'processing';
}

export type DocumentScanPhase = 'front' | 'back' | 'complete';

/** What the business-details step (and the KYB application steps) collect. */
export interface BusinessState {
  /** Picked registry country — null until chosen on a multi-registry flow. */
  country: string | null;
  /** Picked product key — null until chosen / defaulted. */
  product: string | null;
  registrationNumber: string;
  registrationName: string;
  /** Dev/sandbox only: pins the canned outcome served instead of calling the
   *  register. Sent as metadata.sandboxOutcome; production ignores it. */
  sandboxOutcome: string;
  /** ISO 3166-2 registry region, for the four countries whose register is
   *  split by state or emirate. Empty for everywhere else. Rides the search
   *  and the selection-time check; the submission relies on the prepaid
   *  record, mirroring the web SDK. */
  subdivisionCode: string;
  /** "My state or region isn't listed" was chosen: the company is typed in
   *  and the submission says so instead of a region (config/businessRegion.ts). */
  regionNotListed: boolean;
  /** Where key-people invite links are emailed. */
  contactEmail: string;
  address: string;
  email: string;
  phone: string;
  website: string;
  /** Registry facts the applicant states; submitted as their own answer. */
  dateOfIncorporation: string;
  taxId: string;
  vatNumber: string;
  companyType: string;
  natureOfBusiness: string;
}

/**
 * The registry check run when the applicant confirms their company.
 *
 * `skipped` and `limit_reached` are normal outcomes, not failures: the
 * organisation could not be charged (or this application has spent its lookup
 * budget), so the flow carries on and the check happens at submission instead.
 * `register_gap` is a "not found" the server lets continue: the applicant types
 * the company's details in instead (config/businessRegisterGap.ts). `manual`
 * is the applicant's own choice to type the company in: nothing is asked of
 * the register until submission.
 * Mirrors the web SDK's BusinessCheckState — keep the two in lockstep.
 */
export interface BusinessCheckState {
  status:
    | 'idle'
    | 'checking'
    | 'found'
    | 'not_found'
    | 'register_gap'
    | 'manual'
    | 'skipped'
    | 'unavailable'
    | 'limit_reached';
  /** What the register holds, when it answered. */
  company: BusinessCompanyRecord | null;
  /** The officers on file — what makes the key-people question a confirmation. */
  officers: RegistryOfficer[];
  /**
   * The register has not sent the shareholders yet, so `officers` has no
   * owners. The server adds them to the application when they arrive; the
   * key-people step says so (config/ownershipPending.ts).
   */
  ownershipPending: boolean;
  /** Which company was checked (normalised), so a changed number re-runs it. */
  checkedNumber: string | null;
  /**
   * Which form fields the REGISTER filled, as opposed to the applicant.
   *
   * Kept so that changing which company this is can clear exactly those and
   * nothing else. Without it, switching company left the previous register's
   * address and email sitting in the form under the new company's name — and
   * because the prefill only writes into empty fields, those leftovers also
   * blocked the new register's real values from ever landing.
   */
  prefilled: (keyof BusinessState)[];
  /**
   * The company details the server asked the applicant to type in when the
   * register could not find the company (`register_gap`); null otherwise.
   * While set, the details screen shows and requires each of them.
   */
  registerGapRequiredFields: RegisterGapField[] | null;
}

export const EMPTY_BUSINESS_CHECK: BusinessCheckState = {
  status: 'idle',
  company: null,
  officers: [],
  ownershipPending: false,
  checkedNumber: null,
  prefilled: [],
  registerGapRequiredFields: null,
};

/** What `checkBusiness` resolves with. Only a definitive "not on the register"
 *  the server does not let continue stops the flow; the company record is
 *  handed back for the prefill. */
export interface BusinessCheckResult {
  canContinue: boolean;
  company: BusinessCompanyRecord | null;
}

/** One uploaded supporting document. */
export interface BusinessDocumentUpload {
  type: string;
  mediaId: string;
  fileName: string;
  /**
   * Local URI of the picked image, for the slot thumbnail. Kept on the RECORD
   * (not screen state) so the preview survives leaving and re-entering the
   * step. Never submitted.
   */
  previewUri?: string;
  isPdf?: boolean;
  /**
   * The group it was uploaded for. The applicant never says which document it
   * is: the server recognises it, and `type` is the group's first document
   * until then. Absent on an upload restored from before groups were sent.
   */
  group?: string;
  /** Size in bytes, for the uploaded card (absent on a restored session). */
  size?: number;
}

/** The KYB application beyond the registry details. */
export interface BusinessApplicationState {
  keyPeople: KeyPersonEntry[];
  documents: BusinessDocumentUpload[];
  applicantRole: ApplicantRole | null;
  applicantName: string;
  /**
   * The applicant picked THEMSELVES from the entered key people (index into
   * `keyPeople`). Null = they're someone else / nothing picked. The flagged
   * entry is merged server-side with the applicant row — one person, one KYC,
   * one screening, no duplicate invite.
   */
  applicantKeyPersonIndex: number | null;
  /**
   * The applicant attests that no natural person qualifies as a UBO (public
   * share structures, complex trusts, nominee arrangements) - the FATF
   * fallback. An attestation the server records and the org can branch on,
   * never a verdict; the registry lookup still says what it says.
   */
  uboUnidentifiable: boolean;
  /**
   * The people each uploaded company document names, by mediaId, read as the
   * document was uploaded (config/documentPeople.ts). The key-people step
   * merges them in once each (documentPeopleApplied).
   */
  documentPeople?: Record<string, RegistryOfficer[]>;
  /** Documents whose people are already in `keyPeople`: never merged twice. */
  documentPeopleApplied?: string[];
  /** Documents still being read for their people. */
  documentPeopleReading?: string[];
}

export const EMPTY_BUSINESS_APPLICATION: BusinessApplicationState = {
  keyPeople: [],
  documents: [],
  applicantRole: null,
  applicantName: '',
  applicantKeyPersonIndex: null,
  uboUnidentifiable: false,
};

export const EMPTY_BUSINESS: BusinessState = {
  country: null,
  product: null,
  registrationNumber: '',
  registrationName: '',
  sandboxOutcome: '',
  subdivisionCode: '',
  regionNotListed: false,
  contactEmail: '',
  address: '',
  email: '',
  phone: '',
  website: '',
  dateOfIncorporation: '',
  taxId: '',
  vatNumber: '',
  companyType: '',
  natureOfBusiness: '',
};

export interface ContactState {
  emailAddress?: string;
  phoneNumber?: string;
  /** Single-use proof from a passed email check. */
  emailToken?: string;
  /** Single-use proof from a passed phone check. */
  phoneToken?: string;
  /**
   * Channels whose proof the SERVER refused at submit (422
   * contact_verification_required). Proofs are single-use and expire ~30
   * minutes after the OTP check, but they ride session progress and are
   * restored on resume — so a resumed attempt can carry a dead proof while
   * the step still shows "verified". This routes the person back to
   * re-verify instead of a retry that resubmits the same dead token forever;
   * setContactVerified clears its channel.
   */
  expired?: Array<'email' | 'phone'>;
}

/**
 * The smart address the address-collection step gathers. The pin is the map
 * centre the user settled on; the device* fields are the one-shot attest fix
 * taken at Continue (a CLAIM the server evaluates, never a verdict).
 */
export interface AddressState {
  lat: number;
  lng: number;
  accuracy: number | null;
  directions: string;
  /** Building or estate name — back on the edit-details form (user decision
   *  2026-08-31: everything editable, OkHi-style). */
  propertyName: string;
  propertyNumber: string;
  /** A street the applicant TYPED. Prefilled from the map's answer in the
   *  edit-details sheet; stored only once the applicant edits it, so an
   *  untouched prefill is never submitted as their claim. */
  street?: string;
  /** The rest of the OkHi-style edit-details form: unit + area/region
   *  corrections. All applicant claims, stored only when typed; the server
   *  never feeds them into corroboration. undefined = never touched (the
   *  map's prefill shows), '' = cleared. */
  unit?: string;
  neighbourhood?: string;
  city?: string;
  state?: string;
  postcode?: string;
  /**
   * The pin's human-readable line, from a search pick or a reverse geocode.
   * Shown in the flow AND sent with the submission as the applicant-confirmed
   * line: the server prefers it over its own weaker derivation.
   */
  label?: string;
  /** Where the label was PICKED for. Presence means the label is
   *  human-confirmed, so it survives pin nudges instead of being re-derived on
   *  every drag. Absent = the label came from a reverse geocode. Display
   *  bookkeeping — never on the wire. */
  pickedAt?: { lat: number; lng: number };
  /** The applicant explicitly chose to KEEP the picked label after moving the
   *  pin. Reset when the pin crosses the credibility radius, so the question
   *  is asked again exactly once out there. Never on the wire. */
  labelKept?: boolean;
  /** The label broken down — what the details sheet shows as structured rows.
   *  Display only, like label's own anchor fields. */
  parts?: {
    street?: string | null;
    area?: string | null;
    city?: string | null;
    state?: string | null;
    postcode?: string | null;
    /** The pin's own ISO-2, from the geocoder; never a sheet row. */
    country?: string | null;
  };
  /** Street View entrance frame: coordinates only, so the server fetches the
   *  image with its own key. Captured here through the framed
   *  /embed/street-view page in a WebView (FramedStreetView), and also
   *  restored from a session begun on a hosted page. */
  streetView?: { panoId: string; heading: number; pitch: number; fov: number };
  /** "Save this address to my Toden address book" (review step, unticked by
   *  default). Rides the submission as address.book. Never on restore: the
   *  choice is asked again on a resumed session. */
  book?: AddressBookSaveChoice;
  deviceLat?: number;
  deviceLng?: number;
  deviceAccuracy?: number;
  deviceMocked?: boolean;
  capturedAt?: string;
}

/** Document-capture sub-phase — drives the sheet header title/description. */
export type DocumentCapturePhase = 'checking' | 'front' | 'front-preview' | 'back' | 'review';

/** The mediaIds keys settable via `setMediaId`. */
export type MediaIdKey = keyof VerificationMediaIds;

/** One committed multi-ID check. `documentFront/Back` are mediaIds; the
 *  `preview` is LOCAL and never reaches the wire. */
export interface MultiIdSlot {
  idType: IdType;
  idNumber?: string;
  documentFront?: string;
  documentBack?: string;
  /** Each check records its OWN document capture. The row's flat
   *  documentFrontVideo column holds one, so a multi-ID run keeps them per
   *  check or loses all but one. */
  documentFrontVideo?: string;
  documentBackVideo?: string;
  /** This check's own chip read. The chip belongs to a PARTICULAR document, so
   *  sending it top-level attributed it to the primary check — which is how a
   *  passport's chip read was dropped for being submitted alongside a BVN. */
  chipData?: EmrtdReadResult | null;
  /** The capture's review, kept in memory for the back journey (see
   *  lib/documentCapturePreview.ts). Never on the wire, never saved. */
  preview?: DocumentCapturePreview;
}

export interface VerificationState {
  config: ResolvedVerificationConfig;
  api: VerificationApi;

  currentStep: VerificationStep;
  /**
   * The attempt SESSION this run is recorded under (`/session/start`). Null
   * when minting failed or preview — verifying is never conditional on it. It
   * rides the /verify body so the verification adopts the session's id, and it
   * is what the registry check at selection anchors its charge on.
   */
  sessionId: string | null;
  /** The session's own hosted web page (see SessionStartResponse.url). */
  sessionUrl: string | null;
  /**
   * Set when the server refused this session as CANCELLED by the organisation
   * (lib/session-cancelled.ts). Terminal for this run: the flow swaps to the
   * cancelled screen and nothing else is saved or submitted.
   */
  cancelled: { message: string } | null;
  /**
   * Set when the server refused this session as DECLINED
   * (lib/session-declined.ts), from whichever request learned it first: the
   * API client reports every `session_declined` refusal here. Terminal for
   * this run, like `cancelled`: the flow swaps to the declined screen.
   */
  declined: DeclinedSession | null;
  /**
   * Set when the workflow refused this run as a REPEAT for someone already
   * verified on it, or whose earlier verification is still being checked
   * (lib/repeat-refusal.ts), by /session/start or /verify. Terminal for this
   * run, like `cancelled`: the flow swaps to the repeat screen. The first end
   * wins: a run already cancelled or declined is never reworded, and a
   * refused repeat is never reworded as either.
   */
  repeatRefused: RepeatRefusal | null;
  /**
   * What the register said about the company the applicant identified — the
   * paid check run at SELECTION (`/business/select`), so the officer list is
   * already here by the time the key-people step asks for it. `officers` is
   * the prefill's input; `checkedNumber` stops a re-check of the same company.
   */
  businessCheck: BusinessCheckState;
  /**
   * The country picked on the multi-region country-select step. Null on a
   * single-country flow, where `config.country` is the answer.
   */
  selectedCountry: string | null;
  /**
   * The declared country was GUESSED (the address scope's IP default, or a
   * geocode adopted from the applicant's fix) rather than picked, so later
   * evidence may correct it; an explicit pick clears it. Mirrors the web
   * SDK's `countryAutoPicked`. See lib/country-adoption.ts.
   */
  countryAutoPicked: boolean;
  selectedIdType: IdType | null;
  idNumber: string | null;
  /**
   * Multi-ID: which check the applicant is on (0-based), and the ones already
   * committed. A committed slot keeps its capture's review as well as its
   * mediaIds, so stepping back into it reopens what was captured rather than
   * asking for a document that is still perfectly good.
   */
  multiIdSlotIndex: number;
  multiIdSlots: MultiIdSlot[];
  /**
   * Multi-ID: the IDs committed AFTER the one reopened by Go back from a
   * refused photo (`goBackAfterRefusal`), in order. They stay committed while
   * the reopened ID is retaken, and its commit puts them back behind it, so the
   * run returns to the step after the IDs with every ID in place. Dropped if
   * the reopened ID is changed or the applicant steps back past it: a
   * different pick can change what the later IDs may be. In memory only.
   */
  multiIdHeldSlots: MultiIdSlot[];
  /**
   * Multi-ID: what a later check held when the applicant stepped back out of
   * it, by its place in the run, so walking forward to it again finds the
   * same ID with its number and photos still there (user, 2026-12-02: the
   * BVN was empty again after Back to consent and forward). Put back only
   * when that check picks the same ID; dropped when it is committed or the
   * country changes. In memory only.
   */
  multiIdDrafts?: Record<number, MultiIdSlot>;
  /**
   * Multi-ID: the review of the ID being captured, handed over by the capture
   * screen as it leaves, so Back into this ID reopens on it rather than the
   * camera. Moved into the ID's slot on commit and back out on uncommit. In
   * memory only, never saved with the progress; null on a single-ID run.
   */
  documentPreview: DocumentCapturePreview | null;
  /**
   * "Choose another country" on a document from another country that this
   * flow offers: the document's country, its review and its uploads, held
   * until the next country pick (store/document-country.ts). Picking exactly
   * that country brings them back; any other pick drops them. In memory only;
   * null otherwise and always on a multi-ID run.
   */
  documentCountryHint: import('./document-country').DocumentCountryHint | null;
  /**
   * The holder's nationality where the document names one other than its own
   * country (a residence card), from the server's capture check (ISO-2). The
   * liveness voice speaks that accent rather than the issuer's (kyc-core
   * docs/VOICE_GUIDANCE.md, "Who speaks", 2026-12-08). Personal data: never
   * logged, never sent anywhere; cleared with the document.
   */
  holderNationality: string | null;
  /**
   * The captured selfie's local file path, kept CENTRALLY (the liveness
   * screen's own state dies with it on unmount) so leaving the step and
   * returning restores the review screen instead of re-running the whole
   * gesture check. mediaIds.selfie beside it is the durable record; on a
   * restored session the path may be gone while the mediaId survives.
   */
  selfiePreviewUri: string | null;
  /**
   * The still the selfie was cut from, held beside the selfie it belongs to
   * (`forUri`), for the review (lib/selfie-review.ts). Kept here for the same
   * reason as the preview: a return to the finished step ("Selfie already
   * taken") draws the scene, the face in the window, rather than the photo in
   * the window over a plain screen (user report 2026-12-12). On the phone
   * only; never uploaded or persisted.
   */
  selfieScene: { forUri: string; scene: SelfieScene } | null;
  /**
   * Where the selfie (and its liveness video) upload has got to. The liveness
   * step kicks the upload off and, with the review hidden, hands over BEFORE
   * it lands; the submitted step waits on this record rather than on the
   * step that started it (lib/selfie-upload-wait.ts). mediaIds.selfie beside
   * it is the durable proof; this is the in-flight state.
   */
  selfieUpload: SelfieUploadState;
  mediaIds: VerificationMediaIds;
  /**
   * The SHA-256 (lowercase hex) of the exact bytes each signed upload sent,
   * keyed by the media id the server answered with: what the signed capture
   * covers (liveness/signedCapture.ts). Keyed by id, not slot, so a retake's
   * new id can never pick up the old file's hash.
   */
  uploadSha256: Record<string, string>;
  submissionResult: VerificationSubmissionResult | null;
  serverConfig: ServerConfigState;
  documentScanPhase: DocumentScanPhase;
  /** Sub-phase of the document-capture step — synced by the screen so the header
   *  title/description can be phase-aware (mirrors Flutter's docReviewPhase). */
  documentCapturePhase: DocumentCapturePhase;
  /**
   * The liveness step is handing over on a loading screen ("Checking your
   * selfie", then the submitted step's own): the header goes empty, as the
   * submitted step's is, so the loading screen does not jump when the step
   * changes (user report 2026-12-08). Synced by the screen.
   */
  selfieHandingOver: boolean;
  /**
   * True while a full-bleed camera owns the screen.
   *
   * The sheet's header, padding and scroll view are what force a small
   * viewfinder on a short phone — and a camera you have to SCROLL to is a
   * broken camera. When this is set the shell steps out of the way entirely.
   */
  immersiveCapture: boolean;
  /**
   * What the flash overlay should paint, hoisted OUT of the liveness step.
   *
   * It has to be drawn at the sheet root, not inside the step: the step sits in
   * a padded, scrolling body, so an overlay there lights only a fraction of the
   * display — and the screen IS the light source for this check.
   *
   * It cannot be drawn in a modal of its own either. iOS scales a presenting
   * sheet back when a modal appears over it, and RN's `measureInWindow` reports
   * Yoga LAYOUT coordinates, which never reflect that UIKit transform. The
   * cutout would be measured at full size while the preview renders at ~0.77 of
   * it — off by the transform, with no reading that can ever converge. Painting
   * in the same tree means the hole and the preview scale together, so the two
   * agree by construction rather than by measurement.
   */
  flashPaint: { color: string | null; hole: FlashHole | null } | null;
  /**
   * The liveness camera is on screen. Published by the liveness step and read
   * at the sheet root (components/BrightScreen), which lights the screen for
   * it: the light theme and full brightness (lib/bright-screen). A store slot
   * for the same reason as `flashPaint`: the step cannot reach the sheet, and
   * the sheet must outlive the step to put everything back.
   */
  livenessCameraOn: boolean;
  /**
   * Which way the user last moved through the flow.
   *
   * A step that SKIPS ITSELF (no NFC radio, a disabled feature) must skip the
   * way the user was already going. Always advancing forward makes such a step
   * a one-way valve: pressing Back onto it bounces you straight forward again,
   * so the steps before it become unreachable.
   */
  navDirection: 'forward' | 'back';
  /** Answers to the workflow's compliance questionnaire, keyed by field key. */
  questionnaireAnswers: QuestionnaireAnswers;
  /**
   * The bank account the person named (config/bankAccount.ts); null until they
   * do, or when they skipped an optional step. Saved with session progress,
   * like the ID number, so a resumed run still submits it, and restored
   * validate-and-drop (lib/bankAccountResume.ts).
   */
  bankAccount: import('../config/bankAccount').BankAccountEntry | null;
  /** Business (KYB) registry details. Unused on an individual flow. */
  business: BusinessState;
  /** The rest of the KYB application: people, documents, applicant role. */
  businessApplication: BusinessApplicationState;

  /**
   * Supporting documents the person uploaded — artefacts the org holds on
   * file, not the identity evidence this verification is decided on.
   * `fileName` is display only and never rides the wire or session progress.
   */
  supportingDocuments: Array<{
    type: string;
    mediaId: string;
    fileName?: string;
    /**
     * Local URI of the picked image, for the card's thumbnail. Display only,
     * like `fileName`: it never rides the wire or session progress, so a
     * restored attempt shows the slot uploaded without a preview.
     */
    previewUri?: string;
    isPdf?: boolean;
    /** How it was provided, where the workflow lets the applicant sign on screen. */
    method?: 'drawn' | 'uploaded';
  }>;
  /**
   * Set by a KYB submission that requires applicant verification — the
   * KeyPerson id the applicant's own individual check links back to.
   */
  applicantKeyPersonId: string | null;
  /** Per-person hosted-KYC links returned by a KYB submission. */
  keyPeopleInvites: KeyPersonInvite[];
  /**
   * What the client observed while capturing — the flash claim in particular.
   * Sent as CONTEXT, never as a verdict: the server re-analyses the recorded
   * video against the sequence claimed here.
   */
  captureIntegrity: CaptureIntegrity | null;
  /** Silent capture: the unposed frames taken so far, in capture order (see
   *  lib/silentCapture). Kept across retakes; the cap is enforced here. */
  silentFrames: SilentCaptureFrame[];
  /**
   * The MRZ read off the document photo. It is the KEY that unlocks the chip —
   * possession of the document is the access control — and it is also what the
   * server checks the chip's own DG1 against.
   */
  mrzScan: MrzScan | null;
  /**
   * The document side {@link mrzScan} was read from, or null when unknown (the
   * chip step's own scan). A retake of the other side keeps the code: on a
   * two-sided ID, retaking the back must not drop a code read off the front.
   */
  mrzScanSide: DocumentCaptureSide | null;
  /** What the chip returned. Absent when it was skipped or unreadable. */
  chipData: EmrtdReadResult | null;
  /** The chip step played a mocked read instead (lib/testResult.ts chipReadMocked);
   *  cleared with `chipData`, never saved. Sent as `chip: { simulated: true }`. */
  chipSimulated: boolean;
  /** Which kind of document was uploaded as proof of address. */
  poaDocumentType: PoaDocumentType | null;
  /** Its file name, so the uploaded state can name what it has. */
  poaFileName: string | null;
  /** The country the proof of address is from, picked on that step. Not the
   *  ID's country (`selectedCountry`): people live outside the country that
   *  issued their ID. Null until picked; the address scope uses
   *  `selectedCountry`, its declaration, instead (lib/poa-country-gate.ts). */
  poaCountry: string | null;
  /** The smart address, when the address-collection step gathered one. */
  address: AddressState | null;
  /** A saved address picked from the person's Toden address book instead of
   *  capturing one. Replaces `address` on the submission. Never saved to
   *  session progress: the grant behind it is a short-lived credential. */
  addressBookReuse: AddressBookReuse | null;
  /** The address book step's own progress (store/addressBook.ts): kept here
   *  so the sheet header can caption it and Back can step within it. */
  addressBookFlow: AddressBookFlowState;
  /** Local URI of the uploaded entrance photo, so the review step can show it.
   *  A display artefact — never serialised, never restored (a resumed session
   *  holds the mediaId but not the bytes). */
  addressPhotoPreview: string | null;
  /** The presence "how it works" primer was acknowledged this session. */
  addressIntroSeen: boolean;
  /** The business-documents group open now (screens/business-documents), so
   *  Back walks the groups before it leaves the step. Null off that step. */
  businessDocumentGroup: number | null;
  /** The supporting document open now, so Back walks them before it leaves
   *  the step, as it does the business-documents groups. Null off that step. */
  supportingDocumentIndex: number | null;
  /** The entrance step is showing the Street View framer, so the sheet
   *  header says so. Transient: never serialised, never restored. */
  addressEntranceFraming: boolean;
  /** Dev/sandbox only: the pinned address RESULT outcome (the web SDK's
   *  Test-result tabs). Null = the server default. Rides
   *  metadata.sandboxOutcome at submit; production ignores it. */
  addressSandboxOutcome:
    | 'address_attested'
    | 'address_corroborated'
    | 'address_collected'
    | 'address_mismatch'
    | null;
  /**
   * Sandbox and Development only: the result the tester picked on the "Test
   * result" card, null for the real result (lib/testResult.ts). Saved with the
   * session's progress so a resume keeps it; rides `testOutcome` at submit
   * only while Core offers the card.
   */
  testOutcome: TestOutcome | null;
  /**
   * The tester has answered the Test result sheet this session (Real result
   * included), so Continue on the opening step no longer asks. Saved with the
   * progress (lib/testResult.ts testResultPickMade).
   */
  testOutcomeChosen: boolean;
  /**
   * The Test result sheet is open: Continue on the opening step was held
   * until the tester answers it (components/TestResultSheet.tsx).
   */
  testResultAsking: boolean;
  /**
   * The Test result sheet is open in change mode, from the header's tester
   * control: the current pick selected, Continue saves the new one and the
   * flow stays where it is.
   */
  testResultChanging: boolean;
  /**
   * Contact-verification results. The proofs are single-use and ride the
   * /verify submission; the addresses are kept so returning to the step (or a
   * retry) shows what the user already typed rather than a blank field.
   */
  contact: ContactState;
  /** Outstanding contact code, for the header. Null while entering a destination. */
  contactChallenge: ContactChallenge | null;
  isLoading: boolean;
  error: string | null;

  // Actions
  loadServerConfig: () => Promise<void>;
  setCountry: (country: string) => void;
  /** Declare a GUESSED country: the same reset as `setCountry`, flagged so
   *  later evidence may correct it. Mirrors the web SDK's SET_COUNTRY_AUTO. */
  setCountryAuto: (country: string) => void;
  setIdType: (idType: IdType) => void;
  /**
   * Select the country a captured document names WITHOUT clearing the ID
   * type, the photos, the uploads or the capture state (the capture check's
   * "Switch to {country}", store/document-country.ts). No change when
   * `idType` is not the selected ID or is not offered in that country.
   */
  switchDocumentCountry: (country: string, idType: string) => void;
  /**
   * Remember the document's country, its review and its uploads before
   * leaving for the country picker, so a pick of exactly that country keeps
   * them (store/document-country.ts). The uploads leave `mediaIds` meanwhile.
   */
  holdDocumentCountryHint: (country: string, preview: DocumentCapturePreview) => void;
  /** Forget a reopened review once the capture screen has taken it. */
  clearDocumentPreview: () => void;
  setIdNumber: (idNumber: string) => void;
  /** Commit the current slot's evidence (with its kept review) and move to
   *  the next check. */
  commitMultiIdSlot: (nextStep: VerificationStep) => void;
  /** Step BACK into the previous slot, restoring what it captured. */
  uncommitMultiIdSlot: (step: VerificationStep) => void;
  /**
   * Go back from a refused submission to `step`, the step that owns the
   * refusal (lib/submit-recovery.ts). `refused` is the ID a refused photo
   * belongs to on a multi-ID run, when the server names it: that ID is
   * reopened on its camera with the refused side cleared, the IDs before it
   * stay committed and the ones after it are held until it is committed again.
   * Otherwise a jump, as `goToStep`.
   */
  goBackAfterRefusal: (step: VerificationStep, refused?: import('../lib/submit-recovery').RefusedIdCheck | null) => void;
  /** Called by the capture screen as it leaves with a finished capture: on a
   *  multi-ID flow its review is kept so Back into this ID reopens on it. A
   *  single-ID run keeps nothing. */
  keepDocumentPreview: (preview: DocumentCapturePreview) => void;
  setMediaId: (key: MediaIdKey, mediaId: string) => void;
  /** Drop uploaded media ids, e.g. a document capture's before it is uploaded again. */
  clearMediaIds: (keys: MediaIdKey[]) => void;
  /** A document recording that landed: filed beside the still it was captured
   *  with, wherever that still is held (a committed multi-ID check included);
   *  dropped when no capture holds that still any more. */
  attachDocumentRecording: (side: 'front' | 'back', stillMediaId: string, recordingMediaId: string) => void;
  /** A document recording upload still on its way: the submission waits for
   *  it, bounded (lib/documentRecordingUploads.ts). */
  trackDocumentRecording: (pending: import('../lib/documentRecordingUploads').PendingDocumentRecording) => void;
  /** Forget the tracked recording uploads whose capture was retaken. */
  forgetStaleDocumentRecordings: () => void;
  /** Record the SHA-256 of the bytes an upload sent, under the media id it got. */
  setUploadSha256: (mediaId: string, sha256: string) => void;
  /** Record the captured selfie's local path (null on retake). */
  setSelfiePreview: (uri: string | null) => void;
  /** The still [scene] the selfie [forUri] was cut from (null: none). */
  setSelfieScene: (scene: { forUri: string; scene: SelfieScene } | null) => void;
  /** Retake: drop the selfie preview + its uploaded media ids in one set. */
  clearSelfie: () => void;
  /** The upload hook's progress report (see `selfieUpload`). */
  setSelfieUpload: (upload: SelfieUploadState) => void;
  /** Reserve the next silent frame; its slot token, or null at the cap. */
  reserveSilentFrame: (moment: SilentCaptureMoment) => { index: number; capturedAt: string } | null;
  /** Record a silent frame's upload (its mediaId, or null when it failed). */
  settleSilentFrame: (index: number, capturedAt: string, mediaId: string | null) => void;
  setDocumentMediaId: (mediaId: string, side: 'front' | 'back') => void;
  setQuestionnaireAnswer: (key: string, value: QuestionnaireAnswerValue | undefined) => void;
  /** The bank account step's entry; null to clear it (an optional step skipped). */
  setBankAccount: (entry: import('../config/bankAccount').BankAccountEntry | null) => void;
  setContactVerified: (channel: 'email' | 'phone', destination: string, token: string) => void;
  setContactDestination: (channel: 'email' | 'phone', destination: string) => void;
  /** The server refused these channels' proofs at submit — drop the tokens and
   *  flag the channels so their steps re-verify then resubmit. */
  clearContactProofs: (channels: Array<'email' | 'phone'>) => void;
  setBusinessField: <K extends keyof BusinessState>(key: K, value: BusinessState[K]) => void;
  /** Writes the register's answers into empty fields + records which ones it
   *  filled, in one set — so a company change can clear exactly those. */
  applyBusinessPrefill: (
    patch: Partial<BusinessState>,
    prefilled: (keyof BusinessState)[],
  ) => void;
  setSessionId: (sessionId: string, sessionUrl?: string | null) => void;
  /** Stop the flow on the cancelled screen. Idempotent: the first message wins. */
  markCancelled: (message: string) => void;
  /**
   * Stop the flow on the declined screen. Idempotent: the first refusal wins,
   * except that a later call naming the channel fills one the first lacked.
   * With no channel, the contact step on screen (if any) names it.
   */
  markDeclined: (
    refusal: { message: string | null; reasonCode: string | null },
    channel?: DeclinedChannel | null,
  ) => void;
  /**
   * Stop the flow on the repeat screen (lib/repeat-refusal.ts). Idempotent,
   * and the first end wins: a no-op once the run is cancelled, declined or
   * already refused.
   */
  markRepeatRefused: (refusal: RepeatRefusal) => void;
  /** Run the paid registry check for the typed company. Never blocks the flow. */
  checkBusiness: () => Promise<BusinessCheckResult>;
  /** The applicant chose to type the company in (on), or went back to the
   *  search (off): the check becomes `manual`, or starts over. */
  setBusinessManualEntry: (on: boolean) => void;
  /** A region select value: a region, "isn't listed" (the typed-in form), or
   *  '' to clear both (store/businessCheck.ts). */
  setBusinessRegion: (value: string) => void;
  setKeyPeople: (rows: KeyPersonEntry[]) => void;
  /** The key-people list with documents' people merged in, and every document merged so far. */
  applyDocumentPeople: (rows: KeyPersonEntry[], applied: string[]) => void;
  /** A company document's people read started or finished (config/documentPeople.ts). */
  documentPeopleRead: (action: DocumentPeopleAction) => void;
  /** The UBO-exemption attestation (FATF fallback) — see BusinessApplicationState. */
  setUboUnidentifiable: (checked: boolean) => void;
  setBusinessDocument: (doc: BusinessDocumentUpload) => void;
  removeBusinessDocument: (type: string) => void;
  /** Replace the whole document list (a group holds one document). */
  setBusinessDocuments: (docs: BusinessDocumentUpload[]) => void;
  setBusinessDocumentGroup: (index: number | null) => void;
  setSupportingDocumentIndex: (index: number | null) => void;
  setSupportingDocument: (doc: {
    type: string;
    mediaId: string;
    fileName?: string;
    previewUri?: string;
    isPdf?: boolean;
    method?: 'drawn' | 'uploaded';
  }) => void;
  removeSupportingDocument: (type: string) => void;
  setApplicant: (role: ApplicantRole, name: string, keyPersonIndex?: number | null) => void;
  setCaptureIntegrity: (integrity: CaptureIntegrity) => void;
  /** Whether the liveness recording reached the server; merged into the claim. */
  setLivenessVideoReport: (report: LivenessVideoReport) => void;
  /** Records the photo page's code, with the side it was read from when known. */
  setMrzScan: (scan: MrzScan, side?: DocumentCaptureSide | null) => void;
  /**
   * The chip's access key the server's capture check read off the zone, taken
   * as the photo page's code only when none is held and the chip step runs:
   * it stands in for a missed on-device read and never replaces one. `side` is
   * the side the answering check was asked about.
   */
  adoptCheckedMrzScan: (scan: MrzScan, side?: DocumentCaptureSide | null) => void;
  /**
   * Drops the photo page's code: the document is being photographed again.
   * With `retakenSide`, only that side is: a code read off the other side
   * stays (one of unknown side goes).
   */
  clearMrzScan: (retakenSide?: DocumentCaptureSide) => void;
  /** The holder's nationality from the latest capture check (null when it named none). */
  setHolderNationality: (code: string | null) => void;
  setChipData: (data: EmrtdReadResult) => void;
  /** The mocked chip read finished (Sandbox, or Development with a pick). */
  setChipSimulated: () => void;
  setProofOfAddress: (mediaId: string, docType: PoaDocumentType, fileName: string) => void;
  /** The kind picked on the Proof of Address step, before (or without) a file. */
  setPoaDocumentType: (docType: PoaDocumentType) => void;
  /** Where the proof of address is from (outside the address scope). */
  setPoaCountry: (country: string) => void;
  clearProofOfAddress: () => void;
  /** Set / update the smart address (null clears it). */
  setAddress: (address: AddressState | null) => void;
  setAddressSandboxOutcome: (outcome: VerificationState['addressSandboxOutcome']) => void;
  /** The tester's "Test result" pick (null: the real result). */
  setTestOutcome: (outcome: TestOutcome | null) => void;
  /** The Test result sheet's Continue: saves the pick, then makes the held move. */
  confirmTestResult: (outcome: TestOutcome | null) => void;
  /** The Test result sheet closed without Continue: no pick, no move. */
  dismissTestResult: () => void;
  /** Opens the Test result sheet in change mode (the header's tester control). */
  changeTestResult: () => void;
  /** Attach / remove the door photo (null removes it). */
  setAddressPhoto: (mediaId: string | null) => void;
  /** Remember the local URI of the picked entrance photo (null on remove). */
  setAddressPhotoPreview: (uri: string | null) => void;
  /** The applicant acknowledged the presence primer. */
  markAddressIntroSeen: () => void;
  /** The entrance step is (or stops) showing the Street View framer. */
  setAddressEntranceFraming: (framing: boolean) => void;
  /** The review step's "save to my Toden address book" choice. */
  setAddressBookSave: (choice: AddressBookSaveChoice) => void;
  /** Keep (or, with null, drop) a picked saved address. */
  setAddressBookReuse: (reuse: AddressBookReuse | null) => void;
  /** Update the address book step's own progress. */
  patchAddressBookFlow: (patch: Partial<AddressBookFlowState>) => void;
  /** Back to the address book step's start: a new email, or entering instead. */
  restartAddressBook: () => void;
  /** The server refused the picked saved address: ask again on its step. */
  addressBookReuseRefused: () => void;
  /** Drop the pin, its uploaded photo and that photo's preview together — a
   *  half-cleared address would show an entrance for a building nobody
   *  pinned. */
  clearAddress: () => void;
  setDocumentCapturePhase: (phase: DocumentCapturePhase) => void;
  setSelfieHandingOver: (handingOver: boolean) => void;
  setContactChallenge: (challenge: ContactChallenge | null) => void;
  setImmersiveCapture: (immersive: boolean) => void;
  setFlashPaint: (paint: { color: string | null; hole: FlashHole | null } | null) => void;
  setLivenessCameraOn: (on: boolean) => void;
  nextStep: () => void;
  previousStep: () => void;
  goToStep: (step: VerificationStep) => void;
  submitAsync: (onRetry?: (attempt: number, total: number) => void) => Promise<VerificationSubmissionResult>;
  reset: () => void;
}


// ---------------------------------------------------------------------------
// Flow navigation — single source of truth for the 5-step sequence.
// ---------------------------------------------------------------------------

export type VerificationStore = StoreApi<VerificationState>;
