// ---------------------------------------------------------------------------
// Moving a captured document to the country it names.
//
// The server's capture check says when a document is from another country than
// the one picked, and which (lib/documentCaptureCheck). It keeps that reading,
// and the verification reuses it at no cost once the applicant is in the
// document's own country, so moving there must keep everything the capture
// made: the ID type, the photos, the uploads, the chip and MRZ reads. The
// store's ordinary `setCountry` cannot do that: it clears the ID type, because
// the same key can mean another document (or none) elsewhere. These two paths
// keep it, and each one only after asking the ID-type picker's own rule
// (derive idTypeOfferedIn), so the kept ID is always one the country offers.
//
//   • switchedDocumentCountry: the notice's one-tap "Switch to {country}".
//   • the country hint: "Choose another country" leaves for the picker but
//     remembers the document's country, the review and its uploads. Picking
//     exactly that country (with the same ID still selected) brings them back;
//     the capture reopens on the review and Continue checks it again. Any
//     other pick drops the hint, and the document with it, exactly as
//     "Change country" always did.
//
// Never on a multi-ID run: its checks are planned per country, its slots
// belong to the country they were picked in, and its review handover is its
// own (lib/documentCapturePreview). Pure functions of state, so the rules are
// pinned without mounting React Native. Split from verificationStore.ts
// (200-line rule).
// ---------------------------------------------------------------------------

import type { DocumentCapturePreview } from '../lib/documentCapturePreview';
import { idTypeOfferedIn } from './derive';
import type { VerificationMediaIds, VerificationState } from './state';

/** The uploads of the ID document, held by a country hint. */
export type DocumentMediaIds = Pick<
  VerificationMediaIds,
  'documentFront' | 'documentBack' | 'documentFrontVideo' | 'documentBackVideo'
>;

/** What "Choose another country" remembers for a pick of the document's country. */
export interface DocumentCountryHint {
  /** The ISO-2 country the document names. */
  country: string;
  /** The review to reopen on, with the ID type it is of. */
  preview: DocumentCapturePreview;
  /** The uploads, held aside so no other country's pick can submit them. */
  mediaIds: DocumentMediaIds;
}

type HintState = Pick<
  VerificationState,
  'config' | 'serverConfig' | 'selectedIdType' | 'mediaIds' | 'documentCountryHint'
>;

function documentMediaIdsOf(mediaIds: VerificationMediaIds): DocumentMediaIds {
  return {
    documentFront: mediaIds.documentFront,
    documentBack: mediaIds.documentBack,
    documentFrontVideo: mediaIds.documentFrontVideo,
    documentBackVideo: mediaIds.documentBackVideo,
  };
}

function withoutDocumentMediaIds(mediaIds: VerificationMediaIds): VerificationMediaIds {
  return {
    ...mediaIds,
    documentFront: undefined,
    documentBack: undefined,
    documentFrontVideo: undefined,
    documentBackVideo: undefined,
  };
}

/**
 * "Switch to {country}": the document's country is selected and NOTHING the
 * capture made is cleared. Null (no change) when the ID type is not offered
 * there, which the notice already checked; asked again so a stale tap cannot
 * keep an ID the country does not offer.
 */
export function switchedDocumentCountry(
  s: HintState,
  country: string,
  idType: string,
): Partial<VerificationState> | null {
  if (s.selectedIdType !== idType || !idTypeOfferedIn(s, country, idType)) return null;
  return { selectedCountry: country, countryAutoPicked: false, documentCountryHint: null };
}

/**
 * "Choose another country" with a document whose country is on offer: its
 * uploads move into the hint (so a pick of any other country submits none of
 * them, as before), and the hint waits for the pick.
 */
export function heldDocumentCountryHint(
  s: HintState,
  country: string,
  preview: DocumentCapturePreview,
): Partial<VerificationState> {
  return {
    documentCountryHint: { country, preview, mediaIds: documentMediaIdsOf(s.mediaIds) },
    mediaIds: withoutDocumentMediaIds(s.mediaIds),
  };
}

/**
 * A country pick that takes up the hint: exactly the document's country, the
 * hinted ID still selected and offered there. The ID type, the review (marked
 * to be checked again) and the uploads come back. Null when the hint does not
 * apply, and `setCountry` goes on as ever, dropping the hint.
 */
export function countryPickWithHint(s: HintState, country: string): Partial<VerificationState> | null {
  const hint = s.documentCountryHint;
  if (!hint || hint.country !== country.toUpperCase()) return null;
  const idType = hint.preview.idType;
  if (s.selectedIdType !== idType || !idTypeOfferedIn(s, country, idType)) return null;
  return {
    selectedCountry: country,
    countryAutoPicked: false,
    documentCountryHint: null,
    documentPreview: { ...hint.preview, recheck: true },
    mediaIds: { ...s.mediaIds, ...hint.mediaIds },
  };
}
