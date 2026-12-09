// ─── Will the server be able to read these document photos? ──────────────────
//
// The React Native mirror of the web SDK's document capture check and the
// Flutter SDK's. Keep the three in lockstep: the problem order and every
// string below are word for word the same on each platform.
//
// Right after a document side uploads, the server runs the SAME detectors it
// later decides the verification with: the whole document inside the frame
// (all four corners, on every side), a face on the photo printed on the
// front (only when the workflow will compare the selfie with that photo), and
// a readable barcode (only for documents whose details are read from one, such
// as a Nigerian voter's card or driver's licence). Asking here turns a decline
// that arrives by webhook into a retake that costs a few seconds. It also says
// whether the document names the country the applicant picked (the server
// reads the whole document with an AI model, which is why the wait below is
// long) and, when it does not, which country it names (`issuingCountry`).
//
// SWITCHING, NOT RE-SCANNING. The server keeps that reading, and the
// verification reuses it at no cost when the applicant moves to the country
// the document names. So when that country and the same ID type are on offer
// here, the notice offers "Switch to {country}": one tap keeps the photos and
// the uploads and moves on (documentCountrySwitch). A two-sided document's
// back is checked with the front's mediaId so the server reads both together.
//
// A NOTICE, NOT A GATE, WITH ONE EXCEPTION. A face or barcode detector can
// miss, so the applicant can continue past those with the photos they have.
// Not past a cut-off document (user decision 2026-11-21): the server only says
// so when the document clearly runs off the photo, and the verification then
// fails it (`document_cut_off`), so continuing would only spend the attempt.
// Nor past a document from another country: the verification declines it
// (`document_country_mismatch`), and no retake of it can help, so the way on
// is the document's own country, a document from the picked country or a
// different country.
// And the check itself must never block the flow: a timeout, a network error
// or any answer we cannot read counts as "no problem", exactly like a check
// that found nothing wrong.
//
// Pure apart from the runner's timer, so the rules are pinned by a test
// without mounting React Native.

import type {
  DocumentCaptureCheckRequest,
  DocumentCaptureCheckResponse,
  DocumentCaptureSide,
  DocumentChipAccess,
} from '../services/api-types';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';
import { mrzScanFromAccessKey, type MrzScan } from '../mrz/parse';

export type DocumentCaptureCheckResult = DocumentCaptureCheckResponse;

export type CaptureProblemKind = 'wrong_country' | 'not_complete' | 'blurry' | 'no_face' | 'no_barcode';

export interface CaptureProblem {
  side: DocumentCaptureSide;
  kind: CaptureProblemKind;
  /**
   * A wrong-country problem only: the ISO-2 country the document names, when
   * the server said (absent from older servers). The same on every side.
   */
  issuingCountry?: string;
}

/**
 * How long Continue waits for each side's check before treating it as fine.
 * The server reads the whole document with an AI model, which takes up to
 * 8 to 9 seconds, so anything shorter would give up on most real answers.
 */
// 20 s since 2026-12-01: a whole read that answered at 13.2 s on a slow link
// arrived after a 15 s wait had given up, and a passport from another
// country went through. A passport is usually answered from its zone in ~4 s.
export const CAPTURE_CHECK_TIMEOUT_MS = 20000;

// The defaults of the two customisable texts the notice shows; the notice itself
// reads them through `t()` so a workflow can reword them.
export const CAPTURE_CHECK_TITLE = defaultText('uploadDocument.check.title');

export const CAPTURE_CHECK_CONTINUE_ANYWAY = defaultText('common.continueAnyway');

// The wrong-country sheet's fixed words. Not customisable (adding them to the
// customisable-text contract would break the contract the three SDKs are
// tested against), but fixed texts the screens read through t(), so they are
// translated; these are their English.

/** The button that takes the applicant back to pick another country. */
export const CAPTURE_CHECK_CHOOSE_ANOTHER_COUNTRY = defaultText('uploadDocument.check.chooseCountry');

/** The comparison panel's caption over the country the applicant picked. */
export const CAPTURE_CHECK_YOU_CHOSE = defaultText('uploadDocument.check.youChose');

/** The reminder's button that opens the wrong-country sheet again. */
export const CAPTURE_CHECK_SEE_OPTIONS = defaultText('uploadDocument.check.seeOptions');

const SIDE_ORDER: readonly DocumentCaptureSide[] = ['front', 'back'];

/**
 * The problems worth acting on. A document from another country comes first,
 * ahead of everything on either side: no retake of it can fix that, so it
 * decides what the applicant does next. Then front before back and, within a
 * side, a cut-off document first (it is usually why the others failed, and
 * one retake fixes all three), then the face, then the barcode. Only an
 * explicit `false` is a problem: `true` is fine and `null` means the check did
 * not apply or could not look.
 */
export function captureCheckProblems(results: readonly DocumentCaptureCheckResult[]): CaptureProblem[] {
  const problems: CaptureProblem[] = [];
  // One document, one issuer: the first side that named it speaks for both.
  const issuingCountry = results.find((r) => r.country === false && r.issuingCountry)?.issuingCountry;
  for (const side of SIDE_ORDER) {
    if (results.some((r) => r.side === side && r.country === false)) {
      problems.push({ side, kind: 'wrong_country', ...(issuingCountry ? { issuingCountry } : {}) });
    }
  }
  for (const side of SIDE_ORDER) {
    const forSide = results.filter((r) => r.side === side);
    if (forSide.some((r) => r.complete === false)) problems.push({ side, kind: 'not_complete' });
    // Too blurry to read: the verification would fail on it (2026-12-08).
    if (forSide.some((r) => r.sharp === false)) problems.push({ side, kind: 'blurry' });
    if (forSide.some((r) => r.face === false)) problems.push({ side, kind: 'no_face' });
    if (forSide.some((r) => r.barcode === false)) problems.push({ side, kind: 'no_barcode' });
  }
  return problems;
}

/**
 * The closed detail drop-off insights records for a problem (lib/step-log
 * `capture_rejected`): a document not wholly in the frame is cut off; a face
 * or barcode that could not be read has no closer code.
 */
export function captureRejectionDetail(kind: CaptureProblemKind): 'cut_off' | 'blur' | 'other' {
  if (kind === 'not_complete') return 'cut_off';
  return kind === 'blurry' ? 'blur' : 'other';
}

/**
 * Whether the applicant may go on with the photos as they are. Never with a
 * cut-off or blurry document (it must be taken again) or one from another country (it
 * must be swapped, or the country changed): the verification refuses both.
 */
export function canContinueAnyway(problems: readonly CaptureProblem[]): boolean {
  return !problems.some((p) => p.kind === 'not_complete' || p.kind === 'blurry' || p.kind === 'wrong_country');
}

/**
 * Whether the notice offers "Choose another country": only for a document
 * from another country, and only when the flow has somewhere to pick one (a
 * workflow that locks the country has no picker, so the retake is all there is).
 */
export function offersChangeCountry(problems: readonly CaptureProblem[], canPickCountry: boolean): boolean {
  return canPickCountry && problems.some((p) => p.kind === 'wrong_country');
}

/** The country the document names, when a wrong-country problem carries one. */
export function detectedIssuingCountry(problems: readonly CaptureProblem[]): string | null {
  return problems.find((p) => p.kind === 'wrong_country' && p.issuingCountry)?.issuingCountry ?? null;
}

/** What the flow can switch to, for documentCountrySwitch. */
export interface CountrySwitchOptions {
  /** The countries the flow's country picker offers (store/derive countrySelectOptions). */
  countries: readonly string[];
  /** The ID-type picker's own rule: is this ID type offered in that country? */
  offersIdType: (country: string, idType: string) => boolean;
  /** A multi-ID run: its checks are planned per country, so it never switches. */
  multiId: boolean;
  /**
   * The flow has a country picker (store/derive countryPickerStep). Without
   * one the country is settled (a locked country, a KYB applicant who named
   * theirs, a resubmission that leaves the step out) and is not switched.
   */
  canPickCountry: boolean;
}

/**
 * The country "Switch to {country}" moves the applicant to, or null when it
 * is not offered. Only when the server named the document's country, the
 * flow has a country picker and offers that country, the same ID type is offered there (so the photos
 * already taken are of an ID the new country accepts) and the run is not a
 * multi-ID one. Then the server's stored reading is reused and no re-scan is
 * needed.
 */
export function documentCountrySwitch(
  problems: readonly CaptureProblem[],
  idType: string | null,
  options: CountrySwitchOptions,
): string | null {
  const detected = detectedIssuingCountry(problems);
  if (!detected || !idType || options.multiId || !options.canPickCountry) return null;
  if (!options.countries.some((c) => c.toUpperCase() === detected)) return null;
  return options.offersIdType(detected, idType) ? detected : null;
}

/** The problems left once the applicant has switched to the document's country. */
export function problemsAfterCountrySwitch(problems: readonly CaptureProblem[]): CaptureProblem[] {
  return problems.filter((p) => p.kind !== 'wrong_country');
}

/** The sides a retake button is offered for, once each and in problem order. */
export function captureRetakeSides(problems: readonly CaptureProblem[]): DocumentCaptureSide[] {
  const sides: DocumentCaptureSide[] = [];
  for (const p of problems) if (!sides.includes(p.side)) sides.push(p.side);
  return sides;
}

/**
 * The words for one problem. `countryName` is the picked country's name (the
 * SDK's country-name helper), used only by the wrong-country message.
 */
export function captureProblemMessage(kind: CaptureProblemKind, countryName = '', t: TextFn = defaultText): string {
  switch (kind) {
    case 'wrong_country':
      return t('uploadDocument.check.wrongCountry', { country: countryName });
    case 'not_complete':
      return t('uploadDocument.check.notComplete');
    case 'blurry':
      return t('uploadDocument.check.blurry');
    case 'no_face':
      return t('uploadDocument.check.noFace');
    case 'no_barcode':
      return t('uploadDocument.check.noBarcode');
  }
}

/** What the wrong-country sheet calls the document. */
export function captureDocumentNoun(idType: string | null, t: TextFn = defaultText): string {
  if (idType === 'passport') return t('uploadDocument.check.doc.passport');
  if (idType === 'drivers-license') return t('uploadDocument.check.doc.driversLicence');
  return t('uploadDocument.check.doc.id');
}

/** The comparison panel's caption over the country the document names ("Your passport"). */
export function wrongCountryDocumentCaption(noun: string, t: TextFn = defaultText): string {
  return t('uploadDocument.check.yourDoc', { doc: noun });
}

/** The wrong-country sheet's words, from the countries' NAMES. */
export interface WrongCountryCopy {
  title: string;
  body: string;
  switchLabel: string | null;
  retakeLabel: string;
}

/**
 * The words of the wrong-country sheet. `detectedName` is the name of the
 * country the document names (null when an older server did not say),
 * `canSwitch` whether documentCountrySwitch offered it, `canChangeCountry`
 * whether the flow has a country picker to go back to (a locked country has
 * none, so the sheet asks only for a document from the picked country).
 */
export function wrongCountryCopy(
  {
    noun,
    pickedName,
    detectedName,
    canSwitch,
    canChangeCountry,
    uploadOnly,
  }: {
    noun: string;
    pickedName: string;
    detectedName: string | null;
    canSwitch: boolean;
    canChangeCountry: boolean;
    uploadOnly: boolean;
  },
  t: TextFn = defaultText,
): WrongCountryCopy {
  // An upload-only flow never opened a camera, so it does not ask for a scan.
  // The picked country is not in the words (user review 2026-12-01: "Scan a
  // document from South Africa" was too long for a small phone): the button
  // leads with that country's flag instead.
  const retakeLabel = uploadOnly ? t('uploadDocument.check.uploadFrom') : t('uploadDocument.check.scanFrom');
  const title = detectedName
    ? t('uploadDocument.check.issuedIn.title', { doc: noun, country: detectedName })
    : t('uploadDocument.check.issuedIn.unknownTitle', { picked: pickedName });
  const switchLabel = detectedName && canSwitch ? t('uploadDocument.check.switchCountry', { country: detectedName }) : null;
  const body = wrongCountryBody(noun, pickedName, detectedName, switchLabel !== null, canChangeCountry, t);
  return { title, body, switchLabel, retakeLabel };
}

function wrongCountryBody(
  noun: string,
  pickedName: string,
  detectedName: string | null,
  canSwitch: boolean,
  canChangeCountry: boolean,
  t: TextFn,
): string {
  if (detectedName && canSwitch) return t('uploadDocument.check.issuedIn.switchBody', { country: detectedName, doc: noun });
  if (!canChangeCountry) return t('uploadDocument.check.issuedIn.useOnly', { picked: pickedName });
  if (detectedName) return t('uploadDocument.check.issuedIn.notOffered', { country: detectedName, picked: pickedName });
  return t('uploadDocument.check.issuedIn.useOrChoose', { picked: pickedName });
}

/** Whether the check found the document is from another country than the one picked. */
export function hasWrongCountry(problems: readonly CaptureProblem[]): boolean {
  return problems.some((p) => p.kind === 'wrong_country');
}

/** What the review footer draws for the capture check, and whether the sheet is up. */
export interface CaptureNoticeLayout {
  /** The wrong-country bottom sheet is showing. */
  sheet: boolean;
  /**
   * The footer under the photos: the compact wrong-country reminder (whose
   * "See options" opens the sheet again), or the tinted alert the other
   * problems share.
   */
  inline: 'wrong_country_reminder' | 'alert';
}

/**
 * Where the capture check's answer is shown. A document from another country
 * is handled by its bottom sheet, which opens on the answer (`sheetOpen`
 * starts true) and which the applicant may close; the footer then carries a
 * one-line reminder in place of Continue, even when the photos have other
 * problems too: switching country or changing the document comes first, and
 * any problem left after a switch is shown in the alert then.
 */
export function captureNoticeLayout(problems: readonly CaptureProblem[], sheetOpen: boolean): CaptureNoticeLayout {
  if (!hasWrongCountry(problems)) return { sheet: false, inline: 'alert' };
  return { sheet: sheetOpen, inline: 'wrong_country_reminder' };
}

/**
 * The retake button's words. A side picked from the device (upload-only mode)
 * was never taken with the camera, so it is replaced rather than retaken,
 * matching the review screen's own wording.
 */
export function captureRetakeLabel(side: DocumentCaptureSide, uploadOnly: boolean, t: TextFn = defaultText): string {
  if (uploadOnly) return side === 'back' ? t('uploadDocument.replaceBack') : t('uploadDocument.replaceFront');
  return side === 'back' ? t('uploadDocument.retakeBack') : t('uploadDocument.retakeFront');
}

/**
 * The capture check bodies for the sides just uploaded. The back's carries
 * the front's mediaId, so the server reads the two sides of the document
 * together (the front always uploads first).
 */
export function captureCheckRequests(
  uploaded: readonly { side: DocumentCaptureSide; mediaId: string }[],
  base: Omit<DocumentCaptureCheckRequest, 'mediaId' | 'side' | 'frontMediaId'>,
): DocumentCaptureCheckRequest[] {
  const frontMediaId = uploaded.find((u) => u.side === 'front')?.mediaId;
  return uploaded.map(({ side, mediaId }) => ({
    ...base,
    mediaId,
    side,
    ...(side === 'back' && frontMediaId ? { frontMediaId } : {}),
  }));
}

/**
 * Check every uploaded side at once and return what came back in time.
 *
 * Never throws and never waits longer than `timeoutMs` per side: a side whose
 * call rejects or runs out of time is simply left out, which reads as "no
 * problem". The side each result describes is the side we ASKED about, and a
 * field that is not a boolean is read as `null`, so a malformed answer cannot
 * invent a problem.
 */
export async function runCaptureChecks(
  requests: readonly DocumentCaptureCheckRequest[],
  check: (body: DocumentCaptureCheckRequest, signal: AbortSignal) => Promise<DocumentCaptureCheckResponse>,
  timeoutMs: number = CAPTURE_CHECK_TIMEOUT_MS,
): Promise<DocumentCaptureCheckResult[]> {
  const settled = await Promise.all(requests.map((body) => checkOneSide(body, check, timeoutMs)));
  return settled.filter((r): r is DocumentCaptureCheckResult => r !== null);
}

async function checkOneSide(
  body: DocumentCaptureCheckRequest,
  check: (body: DocumentCaptureCheckRequest, signal: AbortSignal) => Promise<DocumentCaptureCheckResponse>,
  timeoutMs: number,
): Promise<DocumentCaptureCheckResult | null> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(null);
    }, timeoutMs);
  });
  try {
    const answered = check(body, controller.signal).then(
      (res): DocumentCaptureCheckResult => ({
        side: body.side,
        face: readVerdict(res?.face),
        barcode: readVerdict(res?.barcode),
        complete: readVerdict(res?.complete),
        country: readVerdict(res?.country),
        // Only beside a wrong-country verdict, and only a real ISO-2 code, so
        // a malformed answer cannot offer a switch to nowhere.
        ...readIssuingCountry(res),
        // The chip's key, only when every field is well formed.
        ...readChipAccess(res),
        // The holder's nationality, only a real ISO-2 code.
        ...readNationality(res),
      }),
    );
    return await Promise.race([answered, timedOut]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function readVerdict(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

function readIssuingCountry(res: DocumentCaptureCheckResponse | undefined): { issuingCountry?: string } {
  if (res?.country !== false) return {};
  const code: unknown = res.issuingCountry;
  return typeof code === 'string' && /^[A-Za-z]{2}$/.test(code) ? { issuingCountry: code.toUpperCase() } : {};
}

function readNationality(res: DocumentCaptureCheckResponse | undefined): { nationality?: string } {
  const code: unknown = res?.nationality;
  return typeof code === 'string' && /^[A-Za-z]{2}$/.test(code) ? { nationality: code.toUpperCase() } : {};
}

/**
 * The holder's nationality from a capture check's answers (any side), or
 * null when none named one: where it is not the document's own country, the
 * liveness voice follows it (kyc-core docs/VOICE_GUIDANCE.md, "Who speaks").
 */
export function holderNationality(results: readonly DocumentCaptureCheckResult[]): string | null {
  return results.find((result) => result.nationality)?.nationality ?? null;
}

function readChipAccess(res: DocumentCaptureCheckResponse | undefined): { chipAccess?: DocumentChipAccess } {
  const access = parseChipAccess(res?.chipAccess);
  return access ? { chipAccess: access } : {};
}

/**
 * The chip's access key from a capture check answer, or null unless every
 * field is well formed: an alphanumeric document number (upper-cased, may run
 * past nine characters) and two six-digit dates. A malformed key would only
 * fail at the chip, after the applicant had been told the photo page was done.
 */
export function parseChipAccess(value: unknown): DocumentChipAccess | null {
  if (!value || typeof value !== 'object') return null;
  const { documentNumber, dateOfBirth, dateOfExpiry } = value as Record<string, unknown>;
  if (typeof documentNumber !== 'string' || typeof dateOfBirth !== 'string' || typeof dateOfExpiry !== 'string') {
    return null;
  }
  const number = documentNumber.trim().toUpperCase();
  if (!/^[A-Z0-9]{1,20}$/.test(number)) return null;
  if (!/^\d{6}$/.test(dateOfBirth) || !/^\d{6}$/.test(dateOfExpiry)) return null;
  return { documentNumber: number, dateOfBirth, dateOfExpiry };
}

/**
 * The chip's access key the check read off the zone (Core 2026-12-01), as the
 * scan the chip step reads: from the first answer that carried a usable one,
 * usually the front's. Null from an older server, or when none did. A passport
 * reads as a TD3 zone, any other ID as TD1.
 */
export function chipAccessScan(
  results: readonly DocumentCaptureCheckResult[],
  options: { passport: boolean; now?: Date },
): MrzScan | null {
  return chipAccessRead(results, options)?.scan ?? null;
}

/**
 * {@link chipAccessScan} with the side of the answer it came from, so a retake
 * of the other side keeps it.
 */
export function chipAccessRead(
  results: readonly DocumentCaptureCheckResult[],
  { passport, now = new Date() }: { passport: boolean; now?: Date },
): { scan: MrzScan; side: DocumentCaptureSide } | null {
  for (const result of results) {
    const access = result.chipAccess;
    if (!access) continue;
    const scan = mrzScanFromAccessKey({ format: passport ? 'TD3' : 'TD1', ...access }, now);
    if (scan) return { scan, side: result.side };
  }
  return null;
}
