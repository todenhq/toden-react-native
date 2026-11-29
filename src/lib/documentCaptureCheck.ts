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
// whether the document's machine-readable zone, read with every check digit
// valid, names the country the applicant picked; it never says which country
// the document IS from.
//
// A NOTICE, NOT A GATE, WITH ONE EXCEPTION. A face or barcode detector can
// miss, so the applicant can continue past those with the photos they have.
// Not past a cut-off document (user decision 2026-11-21): the server only says
// so when the document clearly runs off the photo, and the verification then
// fails it (`document_cut_off`), so continuing would only spend the attempt.
// Nor past a document from another country: the verification declines it
// (`document_country_mismatch`), and no retake of it can help, so the way on
// is a document from the picked country or a different country.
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
} from '../services/api-types';
import { defaultText } from '../i18n/translate';

export type DocumentCaptureCheckResult = DocumentCaptureCheckResponse;

export type CaptureProblemKind = 'wrong_country' | 'not_complete' | 'no_face' | 'no_barcode';

export interface CaptureProblem {
  side: DocumentCaptureSide;
  kind: CaptureProblemKind;
}

/** How long Continue waits for each side's check before treating it as fine. */
export const CAPTURE_CHECK_TIMEOUT_MS = 8000;

// The defaults of the two customisable texts the notice shows; the notice itself
// reads them through `t()` so a workflow can reword them.
export const CAPTURE_CHECK_TITLE = defaultText('uploadDocument.check.title');

export const CAPTURE_CHECK_CONTINUE_ANYWAY = defaultText('common.continueAnyway');

/** The button that takes the applicant back to pick another country. */
export const CAPTURE_CHECK_CHANGE_COUNTRY = 'Change country';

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
  for (const side of SIDE_ORDER) {
    if (results.some((r) => r.side === side && r.country === false)) problems.push({ side, kind: 'wrong_country' });
  }
  for (const side of SIDE_ORDER) {
    const forSide = results.filter((r) => r.side === side);
    if (forSide.some((r) => r.complete === false)) problems.push({ side, kind: 'not_complete' });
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
export function captureRejectionDetail(kind: CaptureProblemKind): 'cut_off' | 'other' {
  return kind === 'not_complete' ? 'cut_off' : 'other';
}

/**
 * Whether the applicant may go on with the photos as they are. Never with a
 * cut-off document (it must be taken again) or one from another country (it
 * must be swapped, or the country changed): the verification refuses both.
 */
export function canContinueAnyway(problems: readonly CaptureProblem[]): boolean {
  return !problems.some((p) => p.kind === 'not_complete' || p.kind === 'wrong_country');
}

/**
 * Whether the notice offers "Change country": only for a document from
 * another country, and only when the flow has somewhere to pick one (a
 * workflow that locks the country has no picker, so the retake is all there is).
 */
export function offersChangeCountry(problems: readonly CaptureProblem[], canPickCountry: boolean): boolean {
  return canPickCountry && problems.some((p) => p.kind === 'wrong_country');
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
export function captureProblemMessage(kind: CaptureProblemKind, countryName = ''): string {
  switch (kind) {
    case 'wrong_country':
      return `This document isn't from ${countryName}. Use a document issued in ${countryName}, or change the country you picked.`;
    case 'not_complete':
      return "We couldn't see the whole of your ID. Retake it with all four corners inside the frame and a little space around the edges.";
    case 'no_face':
      return "We couldn't see the face in the photo on the front of your ID. Retake it in good light, with the ID out of any plastic cover and no glare over the photo.";
    case 'no_barcode':
      return "We couldn't read the barcode on the back of your ID. Retake it with the ID out of any plastic cover, flat, filling the frame and with no glare over the barcode.";
  }
}

/**
 * The retake button's words. A side picked from the device (upload-only mode)
 * was never taken with the camera, so it is replaced rather than retaken,
 * matching the review screen's own wording.
 */
export function captureRetakeLabel(side: DocumentCaptureSide, uploadOnly: boolean): string {
  const verb = uploadOnly ? 'Replace' : 'Retake';
  return `${verb} ${side}`;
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
