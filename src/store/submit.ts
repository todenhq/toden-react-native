// ---------------------------------------------------------------------------
// Building the /verify request.
//
// Split from verificationStore.ts (200-line rule). Pure: state in, request out — so what
// the SDK actually sends can be reasoned about (and tested) without a store, a
// network, or a running flow.
//
// Two rules shape it. A KYB submission carries registry details instead of an
// ID, so the country source, the `idType` slot and the media all differ. And
// every optional block is sent ONLY when the flow collected it: an inactive
// questionnaire must not put an empty object on the verification record, and an
// unconfigured contact proof must not claim a check that never ran.
// ---------------------------------------------------------------------------

import { bankAccountBlock } from './bank-account-submission';
import { configScope, SCOPE_ID_TYPES } from '../lib/scope';
import { collectDeviceMetadata } from '../services/deviceMetadata';
import { shownLanguage } from '../i18n/shown-language';
import { generateRequestId } from '../utils/uuid';
import { hasActiveQuestionnaire, questionnairePayload } from '../config/questionnaire';
import { multiIdSwitchedOff, multiIdWireSlots } from '../lib/multi-id';
import { isBusinessFlow } from '../config/business';
import { addressSubmission, withoutReusedPhoto } from './address-submission';
import { silentCaptureSubmission } from '../lib/silentCapture';
import { businessSubmission, effectiveCountry } from './derive';
import { simulatedChipField, testOutcomeField } from '../lib/testResult';
import type { ClientFingerprint } from '../services/fingerprint';
import type { VerifyRequest } from '../services/api';
import type { CaptureIntegrity } from '../liveness/integritySignals';
import type { CaptureProof } from '../liveness/signedCapture';
import type { VerificationState } from './state';

/** The chip payload as the wire wants it. One builder, so a slot's chip and a
 *  single-ID run's are byte-identical to the server. */
export function nfcPayload(
  chip: NonNullable<VerificationState['chipData']>,
): NonNullable<VerifyRequest['nfc']> {
  return {
    dg1: chip.dg1,
    ...(chip.sod ? { sod: chip.sod } : {}),
    ...(chip.dg2 ? { dg2: chip.dg2 } : {}),
    ...(chip.dg7 ? { dg7: chip.dg7 } : {}),
    ...(chip.dg11 ? { dg11: chip.dg11 } : {}),
    ...(chip.dg12 ? { dg12: chip.dg12 } : {}),
    ...(chip.dg15 ? { dg15: chip.dg15 } : {}),
    ...(chip.aaSignature ? { aaSignature: chip.aaSignature } : {}),
    ...(chip.aaChallengeId ? { aaChallengeId: chip.aaChallengeId } : {}),
    chipAuth: chip.chipAuth,
    // The PACE diagnostic. Read on every session and, until now, dropped here:
    // every RN chip read reached the server with paceOutcome null, so the one
    // question the field exists to answer — did this chip decline PACE, or did
    // ours fail? — was unanswerable for the whole install base. Flutter has
    // always sent it.
    ...(chip.paceOutcome ? { paceOutcome: chip.paceOutcome } : {}),
    ...(chip.paceDetail ? { paceDetail: chip.paceDetail } : {}),
  };
}

/**
 * `metadata.device.integrity`: the liveness claim, and beside it the
 * platform's proof that the uploaded selfie, video and document photos are
 * the files this app sent (`captureProof`, liveness/signedCapture.ts).
 * Undefined when there is neither.
 */
export function submittedIntegrity(
  claim: CaptureIntegrity | null,
  captureProof: CaptureProof | undefined,
): (Partial<CaptureIntegrity> & { captureProof?: CaptureProof }) | undefined {
  if (!claim && !captureProof) return undefined;
  return { ...claim, ...(captureProof ? { captureProof } : {}) };
}

export function buildVerifyRequest(
  state: VerificationState,
  fingerprint: ClientFingerprint | undefined,
  captureProof?: CaptureProof,
): VerifyRequest {
  // A KYB flow submits registry details instead of an ID: a different country
  // source (the picked registry), the product key riding on `idType`, and no
  // capture media at all.
  const business = isBusinessFlow(state.config) ? businessSubmission(state) : null;

  // Multi-ID: every check was committed as a slot, and the whole run submits as
  // ONE verification the server judges by the workflow's pass policy. The FIRST
  // slot fills the single-ID fields, so anything reading a verification's own
  // idType/idNumber keeps one meaning.
  // A country that runs single-ID never sends idChecks, whatever slots a
  // restored or abandoned multi-ID walk left behind.
  const multiSlots =
    !business &&
    state.multiIdSlots.length >= 2 &&
    !multiIdSwitchedOff({ ...state.config, country: effectiveCountry(state) })
      ? state.multiIdSlots
      : null;
  const primary = multiSlots?.[0];
  // Silent capture frames ride an individual submission (a KYB flow's frames
  // belong to the applicant's own leg, submitApplicant.ts).
  const silent = business ? null : silentCaptureSubmission(state.silentFrames);
  // The proof over the files this request carries: on a business request its
  // company documents and premises photo only, made for it by the store; the
  // face capture's rides the applicant's own request (submitApplicant.ts).
  const integrity = submittedIntegrity(state.captureIntegrity, captureProof);

  return {
  country: business ? business.country : effectiveCountry(state),
  // Scoped flows carry the scope's transport marker instead of a picked ID —
  // the server requires a published workflow of the matching scope for it.
  idType: business
    ? business.product
    : configScope(state.config)
      ? SCOPE_ID_TYPES[configScope(state.config)!]
      : (primary?.idType ?? state.selectedIdType ?? ''),
  idNumber: business ? undefined : (primary?.idNumber ?? state.idNumber ?? undefined),
  ...(multiSlots
    ? {
        idChecks: multiIdWireSlots(multiSlots).map((wire, i) => {
          const chip = multiSlots[i]?.chipData;
          return chip ? { ...wire, nfc: nfcPayload(chip) } : wire;
        }),
      }
    : {}),
  ...(business ? { business: business.payload } : {}),
  // The org's user reference (becomes Entity.externalUserId at the KYC seam).
  ...(state.config.userId ? { userId: state.config.userId } : {}),
  userData: business ? undefined : state.config.userData,
  // Multi-ID: the slot documents ride idChecks; only the RUN-level media (the
  // one selfie and its video) sit at the top level. Sending a slot's document
  // here too would file the last ID's capture as though it were the
  // verification's own.
  // A business sends only the premises entrance photo, and only beside the
  // premises pin: the server claims it with the application's media.
  mediaIds: business
    ? state.address && state.mediaIds.addressPhoto
      ? { addressPhoto: state.mediaIds.addressPhoto }
      : {}
    : multiSlots
      ? { ...state.mediaIds, documentFront: undefined, documentBack: undefined, ...withoutReusedPhoto(state), ...silent?.mediaIds }
      : { ...state.mediaIds, ...withoutReusedPhoto(state), ...silent?.mediaIds },
  ...(state.config.workflowId ? { workflowId: state.config.workflowId } : {}),
  // The kind the applicant picked (the server recognises the document within
  // it), and the document's own country: the applicant may not live in the
  // country that issued their ID. Both only beside an uploaded document.
  ...(state.mediaIds.proofOfAddress && state.poaDocumentType ? { proofOfAddressType: state.poaDocumentType } : {}),
  ...(state.mediaIds.proofOfAddress && state.poaCountry ? { proofOfAddressCountry: state.poaCountry } : {}),
  // Supporting documents — artefacts held on file. The server validates them
  // against the resolved workflow's request list and drops anything it did
  // not ask for. File names are display only and never ride the wire.
  ...(state.supportingDocuments.length > 0
    ? {
        supportingDocuments: state.supportingDocuments.map((d) => ({
          type: d.type,
          mediaId: d.mediaId,
          ...(d.method ? { method: d.method } : {}),
        })),
      }
    : {}),
  // The smart address, when the step gathered one. Sent on individual AND
  // business submissions (a KYB flow's pin is the business premises) — the
  // server validates it against the workflow either way.
  // A saved address picked from the Toden address book replaces the capture.
  ...addressSubmission(state),
  ...(state.contact.emailToken || state.contact.phoneToken
    ? {
        contact: {
          ...(state.contact.emailToken ? { emailToken: state.contact.emailToken } : {}),
          ...(state.contact.phoneToken ? { phoneToken: state.contact.phoneToken } : {}),
        },
      }
    : {}),
  // The chip read, when one succeeded.
  //
  // This was the whole point of the NFC step and it was never sent: the read
  // completed, `setChipData` stored the result, and nothing ever put it in the
  // request. Every field the server wants was sitting in the store while the
  // verification recorded no chip at all — passive authentication never ran,
  // the assurance level never reached `chip`, and the dashboard showed nothing.
  //
  // Omitted entirely when absent rather than sent empty: the server treats a
  // present-but-hollow block as a failed read, which is not the same as a
  // document whose chip was never scanned.
  // Multi-ID: the chip rides its OWN check (above) — a top-level payload could
  // only ever be attributed to the primary one.
  ...(!multiSlots && state.chipData ? { nfc: nfcPayload(state.chipData) } : {}),
  // A mocked chip read (Sandbox, or Development with a test result picked):
  // Core cans an authentic read from its test data. Single-ID only.
  ...(!multiSlots ? simulatedChipField(state) : {}),
  // Only sent when the flow actually asked — an inactive questionnaire
  // must not put an empty object on the verification record.
  ...(hasActiveQuestionnaire(state.config.questionnaire)
    ? {
        questionnaire: questionnairePayload(
          state.config.questionnaire!.fields,
          state.questionnaireAnswers,
        ),
      }
    : {}),
  // The bank account step: sent only when the flow asked and the person named
  // an account (an optional step skipped sends nothing).
  ...bankAccountBlock(state),
  // The attempt session this run happened under: the verification adopts its
  // id, and any registry check paid at selection is not paid again at submit.
  ...(state.sessionId ? { sessionId: state.sessionId } : {}),
  // The tester's "Test result" pick, only while Core offers the card; nothing
  // for the real result (lib/testResult.ts).
  ...testOutcomeField(state.serverConfig, state.testOutcome),
  // `metadata` is free-form passthrough. The SDK-owned keys (`requestId` —
  // the server's idempotency key — and `device`) are written AFTER the
  // caller's metadata so consumer keys can never clobber them. The user
  // reference is the top-level `userId` above. Identical on web + Flutter.
  metadata: {
    ...(state.config.metadata ?? {}),
    // Ignored by production, so it is safe to send whenever it is set.
    ...(business && state.business.sandboxOutcome
      ? { sandboxOutcome: state.business.sandboxOutcome }
      : {}),
    // The address flow's Test-result pick (dev/sandbox tabs on the review
    // step) — same contract, same key, no clash: business flows never set it.
    ...(!business && state.addressSandboxOutcome
      ? { sandboxOutcome: state.addressSandboxOutcome }
      : {}),
    requestId: generateRequestId(),
    device: {
      ...(collectDeviceMetadata() as unknown as Record<string, unknown>),
      // The language the flow was shown in, for the verification's result.
      flowLanguage: shownLanguage(state.config.language),
      // Device Intelligence rides the free-form device channel rather
      // than a schema field, so an older server simply ignores it and
      // an older SDK degrades to IP + user-agent only. Off when the
      // workflow disables it — collecting signals nobody will score is
      // data taken for nothing.
      ...(fingerprint ? { fingerprint } : {}),
      // The liveness claim (mode, flash outcome, recording fate). Builds up to
      // 3.1.0 recorded it and never sent it, so the server could neither audit
      // the flash nor tell whether liveness ran at all.
      ...(integrity ? { integrity } : {}),
      // What each submitted silent frame is: its slot, moment and time.
      ...(silent ? { silentCapture: silent.device } : {}),
    },
  },
  };
}

