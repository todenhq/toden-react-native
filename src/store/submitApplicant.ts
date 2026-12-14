// ---------------------------------------------------------------------------
// The APPLICANT's own verification — a SECOND, ordinary INDIVIDUAL submission
// fired after the business one succeeds, linked back to the application via
// `metadata.userId = applicantKeyPersonId` (the server-side contract that binds
// the applicant's KYC to their KeyPerson row). Mirrors the web SDK's
// submitApplicantVerification and Flutter's _submitApplicantVerification.
//
// When the org mapped an applicant workflow (business.applicant.workflowId,
// overlaid onto the config by the workflow gate), its id rides along so the
// server applies THAT workflow's gates, pricing and decision graph.
// ---------------------------------------------------------------------------

import { collectDeviceMetadata } from '../services/deviceMetadata';
import { shownLanguage } from '../i18n/shown-language';
import { generateRequestId } from '../utils/uuid';
import { splitFullName } from '../config/keyPeople';
import { effectiveCountry } from './derive';
import { simulatedChipField, testOutcomeField } from '../lib/testResult';
import { nfcPayload, submittedIntegrity } from './submit';
import { silentCaptureSubmission } from '../lib/silentCapture';
import type { CaptureProof } from '../liveness/signedCapture';
import type { ClientFingerprint } from '../services/fingerprint';
import type { VerifyRequest } from '../services/api';
import type { VerificationState } from './state';

/** Whether the applicant capture leg actually produced something to submit. */
export function applicantMediaCaptured(state: VerificationState): boolean {
  return Boolean(
    state.selectedIdType &&
      (state.mediaIds.selfie || state.mediaIds.documentFront || (state.idNumber ?? '').trim() !== ''),
  );
}

export function buildApplicantVerifyRequest(
  state: VerificationState,
  applicantKeyPersonId: string,
  fingerprint: ClientFingerprint | undefined,
  captureProof?: CaptureProof,
): VerifyRequest {
  // Name: the consumer's userData wins; the applicant-role step's optional
  // full name fills the gaps. Same precedence as the web SDK.
  const cfgUser = state.config.userData;
  const split = splitFullName((state.businessApplication.applicantName ?? '').trim()) ?? {};
  const firstName = cfgUser?.firstName?.trim() || split.firstName;
  const lastName = cfgUser?.lastName?.trim() || split.lastName;
  const userData =
    firstName || lastName
      ? { ...(firstName ? { firstName } : {}), ...(lastName ? { lastName } : {}) }
      : undefined;
  // The applicant's own silent frames: the business submission carries none.
  const silent = silentCaptureSubmission(state.silentFrames);
  const integrity = submittedIntegrity(state.captureIntegrity, captureProof);

  return {
    // The application's session rides along: the server refuses an applicant
    // verification that does not name it (409 applicant_session_required).
    // Without it every embedded applicant check was refused, the refusal was
    // swallowed by the fire-and-forget caller, and reopening the app resumed
    // the application at the applicant's ID step. Mirrors the web SDK.
    ...(state.sessionId ? { sessionId: state.sessionId } : {}),
    // The tester's "Test result" pick reaches the applicant's own verification
    // too, so the whole application ends the way it was picked (lib/testResult.ts).
    ...testOutcomeField(state.serverConfig, state.testOutcome),
    // The applicant's own leg country — their country-select choice (or the
    // overlaid applicant workflow's / registry fallback), never forced to the
    // business registry country.
    country: effectiveCountry(state),
    idType: state.selectedIdType ?? '',
    ...(state.idNumber?.trim() ? { idNumber: state.idNumber } : {}),
    ...(state.config.applicantWorkflowId ? { workflowId: state.config.applicantWorkflowId } : {}),
    ...(userData ? { userData } : {}),
    mediaIds: { ...state.mediaIds, ...silent?.mediaIds },
    // The chip read, when the leg ran the NFC step (an overlaid applicant
    // workflow can enable it). Built by the SHARED builder, not a second copy
    // of the block: a hand-rolled twin drifts silently, and the applicant's
    // chip must reach the server in the same shape as everyone else's.
    ...(state.chipData ? { nfc: nfcPayload(state.chipData) } : {}),
    // A mocked chip read on the leg's chip step (lib/testResult.ts).
    ...simulatedChipField(state),
    // NO top-level `userId` here on purpose: the server prefers it over
    // metadata.userId, so sending the org's own user ref would sever the
    // KeyPerson link this submission exists to make.
    metadata: {
      ...(state.config.metadata ?? {}),
      requestId: generateRequestId(),
      device: {
        ...(collectDeviceMetadata() as unknown as Record<string, unknown>),
        // The language the flow was shown in, for the verification's result.
        flowLanguage: shownLanguage(state.config.language),
        ...(fingerprint ? { fingerprint } : {}),
        // The applicant's liveness claim and the proof over their selfie and
        // video, as on the individual submission.
        ...(integrity ? { integrity } : {}),
        ...(silent ? { silentCapture: silent.device } : {}),
      },
      // The link back to the application — written last so nothing clobbers it.
      userId: applicantKeyPersonId,
    },
  };
}
