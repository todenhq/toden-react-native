import { readFileSync } from 'fs';
import { join } from 'path';

import {
  CAPTURE_CHECK_CHOOSE_ANOTHER_COUNTRY,
  CAPTURE_CHECK_CONTINUE_ANYWAY,
  CAPTURE_CHECK_TITLE,
  canContinueAnyway,
  captureCheckProblems,
  captureProblemMessage,
  captureRetakeLabel,
  captureRejectionDetail,
  captureRetakeSides,
  offersChangeCountry,
  runCaptureChecks,
  type DocumentCaptureCheckResult,
} from '../lib/documentCaptureCheck';
import type { DocumentCaptureCheckRequest } from '../services/api-types';
import { countryPickerStep } from '../store/derive';
import { INITIAL_SERVER_CONFIG } from '../store/serverConfig';
import type { VerificationState } from '../store/state';

// ─── The document capture check ──────────────────────────────────────────────
//
// After a document side uploads, the server says whether it could see the face
// on the printed photo and read the barcode. Only an explicit `false` asks for
// a retake, and nothing about the check may ever stop the applicant going on.

const result = (
  side: 'front' | 'back',
  face: boolean | null,
  barcode: boolean | null,
  complete: boolean | null = null,
  country: boolean | null = null,
): DocumentCaptureCheckResult => ({ side, face, barcode, complete, country });

describe('captureCheckProblems', () => {
  it('finds nothing when every check passed or did not apply', () => {
    expect(captureCheckProblems([result('front', true, null), result('back', null, true)])).toEqual([]);
    expect(captureCheckProblems([result('front', null, null), result('back', null, null)])).toEqual([]);
    expect(captureCheckProblems([])).toEqual([]);
  });

  it('asks for the front when the printed photo shows no face', () => {
    expect(captureCheckProblems([result('front', false, null)])).toEqual([{ side: 'front', kind: 'no_face' }]);
  });

  it('asks for the back when its barcode does not read', () => {
    expect(captureCheckProblems([result('back', null, false)])).toEqual([{ side: 'back', kind: 'no_barcode' }]);
  });

  it('puts the front before the back whatever order the answers came in', () => {
    expect(captureCheckProblems([result('back', null, false), result('front', false, null)])).toEqual([
      { side: 'front', kind: 'no_face' },
      { side: 'back', kind: 'no_barcode' },
    ]);
  });

  it('puts the face before the barcode on the same side', () => {
    expect(captureCheckProblems([result('front', false, false)])).toEqual([
      { side: 'front', kind: 'no_face' },
      { side: 'front', kind: 'no_barcode' },
    ]);
  });
});

describe('captureRetakeSides', () => {
  it('offers each side once, in problem order', () => {
    const problems = captureCheckProblems([result('back', null, false), result('front', false, false)]);
    expect(captureRetakeSides(problems)).toEqual(['front', 'back']);
    expect(captureRetakeSides([])).toEqual([]);
  });
});

describe('a document cut off at the frame', () => {
  it('asks for a retake of that side on false, before the face and the barcode', () => {
    const problems = captureCheckProblems([result('back', null, false, false), result('front', false, null, false)]);
    expect(problems).toEqual([
      { side: 'front', kind: 'not_complete' },
      { side: 'front', kind: 'no_face' },
      { side: 'back', kind: 'not_complete' },
      { side: 'back', kind: 'no_barcode' },
    ]);
    expect(captureRetakeSides(captureCheckProblems([result('back', null, null, false)]))).toEqual(['back']);
  });

  it('asks nothing on true or null', () => {
    expect(captureCheckProblems([result('front', null, null, null), result('back', null, null, true)])).toEqual([]);
  });

  it('reads the server answer, and an older server that leaves it out as null', async () => {
    const body: DocumentCaptureCheckRequest = { mediaId: 'med_f', side: 'front', country: 'NG', idType: 'pvc' };
    const cut = await runCaptureChecks([body], async () => ({ side: 'front', face: null, barcode: null, complete: false }));
    expect(captureCheckProblems(cut)).toEqual([{ side: 'front', kind: 'not_complete' }]);
    const older = await runCaptureChecks([body], async () => ({ side: 'front', face: null, barcode: null }));
    expect(older).toEqual([result('front', null, null, null)]);
    expect(captureCheckProblems(older)).toEqual([]);
  });
});

describe('a document from another country', () => {
  const body: DocumentCaptureCheckRequest = { mediaId: 'med_f', side: 'front', country: 'ZA', idType: 'passport' };

  it('reads the server answer, and an older server that leaves it out as null', async () => {
    const wrong = await runCaptureChecks([body], async () => ({ side: 'front', face: null, barcode: null, country: false }));
    expect(wrong).toEqual([result('front', null, null, null, false)]);
    expect(captureCheckProblems(wrong)).toEqual([{ side: 'front', kind: 'wrong_country' }]);
    const older = await runCaptureChecks([body], async () => ({ side: 'front', face: null, barcode: null }));
    expect(older).toEqual([result('front', null, null, null, null)]);
    const odd = await runCaptureChecks([body], async () => ({
      side: 'front',
      face: null,
      barcode: null,
      country: 'NG' as unknown as boolean,
    }));
    expect(odd).toEqual([result('front', null, null, null, null)]);
  });

  it('comes first, ahead of every problem on either side', () => {
    const problems = captureCheckProblems([
      result('front', false, null, false),
      result('back', null, false, null, false),
    ]);
    expect(problems).toEqual([
      { side: 'back', kind: 'wrong_country' },
      { side: 'front', kind: 'not_complete' },
      { side: 'front', kind: 'no_face' },
      { side: 'back', kind: 'no_barcode' },
    ]);
    expect(captureRetakeSides(problems)).toEqual(['back', 'front']);
  });

  it('blocks: there is no continuing past it', () => {
    expect(canContinueAnyway([{ side: 'front', kind: 'wrong_country' }])).toBe(false);
    expect(canContinueAnyway([{ side: 'front', kind: 'wrong_country' }, { side: 'front', kind: 'no_face' }])).toBe(false);
  });

  it('never blocks on true or null', () => {
    const fine = [result('front', null, null, null, true), result('back', null, null, null, null)];
    expect(captureCheckProblems(fine)).toEqual([]);
    expect(canContinueAnyway(captureCheckProblems(fine))).toBe(true);
    expect(captureCheckProblems([result('front', false, null, null, true)])).toEqual([{ side: 'front', kind: 'no_face' }]);
    expect(canContinueAnyway(captureCheckProblems([result('front', false, null, null, true)]))).toBe(true);
  });

  it('offers Choose another country only for this problem and only where the flow has a picker', () => {
    expect(offersChangeCountry([{ side: 'front', kind: 'wrong_country' }], true)).toBe(true);
    expect(offersChangeCountry([{ side: 'front', kind: 'wrong_country' }], false)).toBe(false);
    expect(offersChangeCountry([{ side: 'front', kind: 'not_complete' }], true)).toBe(false);
    const notice = readFileSync(join(__dirname, '..', 'screens', 'document', 'CaptureCheckNotice.tsx'), 'utf8');
    expect(notice).toContain('offersChangeCountry(problems, onChangeCountry !== null)');
    const step = readFileSync(join(__dirname, '..', 'screens', 'DocumentCaptureStep.tsx'), 'utf8');
    expect(step).toContain('useFlowState(countryPickerStep)');
  });

  it('records the rejection with the closed detail the server knows', () => {
    expect(captureRejectionDetail('wrong_country')).toBe('other');
  });
});

describe('where Choose another country goes', () => {
  const state = (config: Record<string, unknown>, extra: Partial<VerificationState> = {}): VerificationState =>
    ({
      config: { countries: [{ country: 'NG' }, { country: 'ZA' }], ...config },
      serverConfig: INITIAL_SERVER_CONFIG,
      selectedIdType: 'passport',
      selectedCountry: 'ZA',
      multiIdSlots: [],
      multiIdSlotIndex: 0,
      businessApplication: { applicantRole: null, applicantName: '', applicantKeyPersonIndex: null },
      addressBookReuse: null,
      ...extra,
    }) as unknown as VerificationState;

  it('goes to the ID-type step on the combined layout, which carries the country row', () => {
    expect(countryPickerStep(state({}))).toBe('id-type');
  });

  it('goes to the country step when the workflow keeps one of its own', () => {
    expect(countryPickerStep(state({ idSelectionLayout: 'separate' }))).toBe('country-select');
  });

  it('goes nowhere when the country is locked', () => {
    // A single country (`lockCountry` narrows the list to one) has no picker.
    expect(countryPickerStep(state({ countries: [{ country: 'ZA' }] }))).toBeNull();
    expect(countryPickerStep(state({ countries: [{ country: 'ZA' }], idSelectionLayout: 'separate' }))).toBeNull();
    // A multi-ID run past its first check has settled its country.
    expect(countryPickerStep(state({}, { multiIdSlotIndex: 1 }))).toBeNull();
  });
});

describe('the words', () => {
  it('matches the web and Flutter SDKs word for word', () => {
    expect(captureProblemMessage('no_face')).toBe(
      "We couldn't see the face in the photo on the front of your ID. Retake it in good light, with the ID out of any plastic cover and no glare over the photo.",
    );
    expect(captureProblemMessage('no_barcode')).toBe(
      "We couldn't read the barcode on the back of your ID. Retake it with the ID out of any plastic cover, flat, filling the frame and with no glare over the barcode.",
    );
    expect(captureProblemMessage('not_complete')).toBe(
      "We couldn't see the whole of your ID. Retake it with all four corners inside the frame and a little space around the edges.",
    );
    expect(captureProblemMessage('wrong_country', 'South Africa')).toBe(
      "This document isn't from South Africa. Use a document issued in South Africa, or change the country you picked.",
    );
    expect(CAPTURE_CHECK_CHOOSE_ANOTHER_COUNTRY).toBe('Choose another country');
    expect(CAPTURE_CHECK_TITLE).toBe('Check your photos');
    expect(CAPTURE_CHECK_CONTINUE_ANYWAY).toBe('Continue anyway');
  });

  it('lets the applicant continue past a face or barcode that could not be read, never past a cut-off document', () => {
    expect(canContinueAnyway([{ side: 'front', kind: 'no_face' }, { side: 'back', kind: 'no_barcode' }])).toBe(true);
    expect(canContinueAnyway([{ side: 'front', kind: 'not_complete' }])).toBe(false);
    expect(canContinueAnyway([{ side: 'front', kind: 'no_face' }, { side: 'back', kind: 'not_complete' }])).toBe(false);
    // The notice draws the button only where the rule allows it.
    const notice = readFileSync(join(__dirname, '..', 'screens', 'document', 'CaptureCheckNotice.tsx'), 'utf8');
    expect(notice).toContain('{canContinueAnyway(problems) ? (');
  });

  it('retakes a camera capture and replaces a photo picked from the device', () => {
    expect(captureRetakeLabel('front', false)).toBe('Retake front');
    expect(captureRetakeLabel('back', false)).toBe('Retake back');
    expect(captureRetakeLabel('front', true)).toBe('Replace front');
    expect(captureRetakeLabel('back', true)).toBe('Replace back');
  });

  it('writes none of it with an em dash', () => {
    const words = [
      captureProblemMessage('no_face'),
      captureProblemMessage('no_barcode'),
      captureProblemMessage('not_complete'),
      captureProblemMessage('wrong_country', 'Nigeria'),
      CAPTURE_CHECK_CHOOSE_ANOTHER_COUNTRY,
      CAPTURE_CHECK_TITLE,
      CAPTURE_CHECK_CONTINUE_ANYWAY,
      captureRetakeLabel('front', false),
      captureRetakeLabel('back', true),
    ];
    for (const text of words) expect(text).not.toMatch(/—/);
    // The notice's own screen reader words live in the component.
    const notice = readFileSync(join(__dirname, '..', 'screens', 'document', 'CaptureCheckNotice.tsx'), 'utf8');
    expect(notice).not.toMatch(/—/);
  });
});

describe('runCaptureChecks never blocks the flow', () => {
  const request = (side: 'front' | 'back'): DocumentCaptureCheckRequest => ({
    mediaId: `med_${side}`,
    side,
    country: 'NG',
    idType: 'pvc',
  });

  it('checks every side at once and keeps the side it asked about', async () => {
    const calls: string[] = [];
    const results = await runCaptureChecks([request('front'), request('back')], async (body) => {
      calls.push(body.side);
      // A server answer naming the wrong side must not move the problem.
      return { side: 'front', face: body.side === 'front' ? false : null, barcode: body.side === 'back' ? false : null };
    });
    expect(calls).toEqual(['front', 'back']);
    expect(results).toEqual([result('front', false, null), result('back', null, false)]);
  });

  it('leaves out a side whose call fails', async () => {
    const results = await runCaptureChecks([request('front'), request('back')], async (body) => {
      if (body.side === 'front') throw new Error('network');
      return { side: 'back', face: null, barcode: false };
    });
    expect(results).toEqual([result('back', null, false)]);
  });

  it('leaves out a side that runs out of time, and aborts its request', async () => {
    let aborted = false;
    const results = await runCaptureChecks(
      [request('front')],
      (_body, signal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            aborted = true;
            reject(new Error('aborted'));
          });
        }),
      10,
    );
    expect(results).toEqual([]);
    expect(aborted).toBe(true);
  });

  it('reads anything that is not a boolean as not applicable', async () => {
    const results = await runCaptureChecks([request('front')], async () => {
      return { side: 'front', face: 'no' as unknown as boolean, barcode: undefined as unknown as null };
    });
    expect(results).toEqual([result('front', null, null)]);
    expect(captureCheckProblems(results)).toEqual([]);
  });
});

// ─── The holder's nationality (kyc-core docs/VOICE_GUIDANCE.md, "Who speaks", 2026-12-08) ─

describe("the holder's nationality from the capture check", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { holderNationality, runCaptureChecks: run } = require('../lib/documentCaptureCheck') as typeof import('../lib/documentCaptureCheck');
  const card: DocumentCaptureCheckRequest = { mediaId: 'med_1', side: 'back', country: 'CI', idType: 'residence-card' };

  it('keeps a real ISO-2 code from any side, upper case', async () => {
    const results = await run([card], async () => ({ side: 'back', face: null, barcode: null, country: true, nationality: 'ng' }));
    expect(holderNationality(results)).toBe('NG');
  });

  it('keeps nothing from an older server, or from an answer that is not a country code', async () => {
    expect(holderNationality(await run([card], async () => ({ side: 'back', face: null, barcode: null })))).toBeNull();
    expect(holderNationality(await run([card], async () => ({ side: 'back', face: null, barcode: null, nationality: 'Nigerian' })))).toBeNull();
  });

  it('is what the liveness voice is matched to, before the country of the document', () => {
    const source = readFileSync(join(__dirname, '../screens/LivenessStep.tsx'), 'utf8');
    expect(source).toContain('s.holderNationality ?? s.selectedCountry ?? s.config.country');
  });
});

describe('a blurry document (2026-12-08)', () => {
  // The verification fails a document too blurry to read, so it is taken
  // again before submitting, with no way past it.
  it('asks for a retake after a cut-off document, and never lets it through', () => {
    const problems = captureCheckProblems([{ side: 'front', face: null, barcode: null, complete: false, sharp: false }]);
    expect(problems.map((p) => p.kind)).toEqual(['not_complete', 'blurry']);
    expect(canContinueAnyway([{ side: 'front', kind: 'blurry' }])).toBe(false);
    expect(captureProblemMessage('blurry')).toMatch(/blurry/);
    expect(captureRejectionDetail('blurry')).toBe('blur');
  });

  it('says nothing when the server did not measure the focus', () => {
    expect(captureCheckProblems([{ side: 'front', face: null, barcode: null }])).toEqual([]);
  });
});
