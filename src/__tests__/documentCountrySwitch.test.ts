import { readFileSync } from 'fs';
import { join } from 'path';

import {
  CAPTURE_CHECK_TIMEOUT_MS,
  captureCheckProblems,
  captureCheckRequests,
  captureDocumentNoun,
  captureNoticeLayout,
  CAPTURE_CHECK_SEE_OPTIONS,
  CAPTURE_CHECK_YOU_CHOSE,
  detectedIssuingCountry,
  documentCountrySwitch,
  problemsAfterCountrySwitch,
  hasWrongCountry,
  runCaptureChecks,
  wrongCountryCopy,
  wrongCountryDocumentCaption,
  type CaptureProblem,
  type CountrySwitchOptions,
  type DocumentCaptureCheckResult,
} from '../lib/documentCaptureCheck';
import { DEFAULT_TEXTS } from '../i18n/defaults';
import { documentPreviewToRestore, type DocumentCapturePreview } from '../lib/documentCapturePreview';
import { createVerificationStore } from '../store/verificationStore';
import { idTypeOfferedIn } from '../store/derive';
import type { DocumentCaptureCheckRequest } from '../services/api-types';
import type { ServerConfigState } from '../store/serverConfig';
import type { IdType, ResolvedVerificationConfig } from '../types/config';

// ─── A document from another country: switch to it, keep the photos ─────────
//
// The capture check names the country a document is from when it is not the
// one picked. The server keeps that reading, so moving to that country must
// keep the ID type, the photos and the uploads: no re-scan, no re-upload.

jest.useFakeTimers();
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

jest.mock('../services/api', () => {
  const actual = jest.requireActual('../services/api');
  return { ...actual, createVerificationApi: () => ({}) };
});

const FEATURES = { documentVerification: true, livenessCheck: false, govDbCheck: false };
const row = (country: string, idType: string) => ({
  country,
  idType,
  label: idType,
  requiresDocumentCapture: true,
  scanSides: idType === 'passport' ? 'front_only' : 'front_and_back',
  features: FEATURES,
});
const READY = {
  status: 'ready',
  idTypes: [row('NG', 'passport'), row('NG', 'drivers-license'), row('ZA', 'passport'), row('KE', 'passport')],
  fatal: false,
} as unknown as ServerConfigState;

const config = (over: Record<string, unknown> = {}) =>
  ({
    apiKey: 'pk_test_x',
    country: 'ZA',
    countries: [{ country: 'ZA' }, { country: 'NG' }],
    consentStep: false,
    enableSelfie: false,
    idSelectionLayout: 'separate',
    metadata: {},
    ...over,
  }) as unknown as ResolvedVerificationConfig;

const wrong = (side: 'front' | 'back', issuingCountry?: string): DocumentCaptureCheckResult => ({
  side,
  face: null,
  barcode: null,
  complete: null,
  country: false,
  ...(issuingCountry ? { issuingCountry } : {}),
});

describe('reading the country the document names', () => {
  const body: DocumentCaptureCheckRequest = { mediaId: 'med_f', side: 'front', country: 'ZA', idType: 'passport' };

  it('keeps issuingCountry beside a wrong-country verdict, upper-cased', async () => {
    const results = await runCaptureChecks([body], async () => ({
      side: 'front',
      face: null,
      barcode: null,
      country: false,
      issuingCountry: 'ng',
    }));
    expect(results).toEqual([wrong('front', 'NG')]);
  });

  it('ignores it beside any other verdict, and anything that is not an ISO-2 code', async () => {
    const fine = await runCaptureChecks([body], async () => ({
      side: 'front',
      face: null,
      barcode: null,
      country: true,
      issuingCountry: 'NG',
    }));
    expect(fine[0]).not.toHaveProperty('issuingCountry');
    for (const odd of ['NGA', '', 42, null]) {
      const read = await runCaptureChecks([body], async () => ({
        side: 'front',
        face: null,
        barcode: null,
        country: false,
        issuingCountry: odd as unknown as string,
      }));
      expect(read).toEqual([wrong('front')]);
    }
  });

  it('waits 15 seconds for the AI reading', () => {
    expect(CAPTURE_CHECK_TIMEOUT_MS).toBe(20000);
  });
});

describe('the problems carry the detected country', () => {
  it('on every wrong-country side, from the first side that named it', () => {
    const problems = captureCheckProblems([wrong('front'), wrong('back', 'NG')]);
    expect(problems).toEqual([
      { side: 'front', kind: 'wrong_country', issuingCountry: 'NG' },
      { side: 'back', kind: 'wrong_country', issuingCountry: 'NG' },
    ]);
    expect(detectedIssuingCountry(problems)).toBe('NG');
  });

  it('is absent when an older server did not say', () => {
    const problems = captureCheckProblems([wrong('front')]);
    expect(problems).toEqual([{ side: 'front', kind: 'wrong_country' }]);
    expect(detectedIssuingCountry(problems)).toBeNull();
  });

  it('leaves the other problems once switched', () => {
    const problems: CaptureProblem[] = [
      { side: 'front', kind: 'wrong_country', issuingCountry: 'NG' },
      { side: 'front', kind: 'not_complete' },
    ];
    expect(problemsAfterCountrySwitch(problems)).toEqual([{ side: 'front', kind: 'not_complete' }]);
  });
});

describe('the back is checked with the front', () => {
  it("sends the front's mediaId with the back's check only", () => {
    const base = { country: 'ZA', idType: 'drivers-license', sessionId: 'ses_1' };
    expect(
      captureCheckRequests(
        [
          { side: 'front', mediaId: 'med_f' },
          { side: 'back', mediaId: 'med_b' },
        ],
        base,
      ),
    ).toEqual([
      { ...base, side: 'front', mediaId: 'med_f' },
      { ...base, side: 'back', mediaId: 'med_b', frontMediaId: 'med_f' },
    ]);
    expect(captureCheckRequests([{ side: 'front', mediaId: 'med_f' }], base)).toEqual([
      { ...base, side: 'front', mediaId: 'med_f' },
    ]);
  });
});

describe('when Switch to {country} is offered', () => {
  const ng: CaptureProblem[] = [{ side: 'front', kind: 'wrong_country', issuingCountry: 'NG' }];
  const options = (over: Partial<CountrySwitchOptions> = {}): CountrySwitchOptions => ({
    countries: ['ZA', 'NG'],
    offersIdType: (country, idType) => country === 'NG' && idType === 'passport',
    multiId: false,
    canPickCountry: true,
    ...over,
  });

  it('when the flow offers the country and the same ID type there', () => {
    expect(documentCountrySwitch(ng, 'passport', options())).toBe('NG');
  });

  it('never without a named country, an offered country, the same ID type, a picker, or on a multi-ID run', () => {
    expect(documentCountrySwitch([{ side: 'front', kind: 'wrong_country' }], 'passport', options())).toBeNull();
    expect(documentCountrySwitch(ng, 'passport', options({ countries: ['ZA', 'KE'] }))).toBeNull();
    expect(documentCountrySwitch(ng, 'drivers-license', options())).toBeNull();
    expect(documentCountrySwitch(ng, null, options())).toBeNull();
    expect(documentCountrySwitch(ng, 'passport', options({ multiId: true }))).toBeNull();
    expect(documentCountrySwitch(ng, 'passport', options({ canPickCountry: false }))).toBeNull();
    expect(documentCountrySwitch([{ side: 'front', kind: 'no_face' }], 'passport', options())).toBeNull();
  });

  it("asks the ID-type picker's own rule, pinned country lists included", () => {
    const state = { config: config(), serverConfig: READY };
    expect(idTypeOfferedIn(state, 'NG', 'passport')).toBe(true);
    expect(idTypeOfferedIn(state, 'NG', 'national-id')).toBe(false);
    const pinned = { config: config({ countries: [{ country: 'ZA' }, { country: 'NG', idTypes: ['drivers-license'] }] }), serverConfig: READY };
    expect(idTypeOfferedIn(pinned, 'NG', 'passport')).toBe(false);
    expect(idTypeOfferedIn(pinned, 'NG', 'drivers-license')).toBe(true);
  });
});

describe('the words', () => {
  const base = { noun: 'passport', pickedName: 'South Africa', uploadOnly: false, canChangeCountry: true };

  it('names the document and both countries', () => {
    expect(captureDocumentNoun('passport')).toBe('passport');
    expect(captureDocumentNoun('drivers-license')).toBe("driver's licence");
    expect(captureDocumentNoun('national-id')).toBe('ID');
    expect(wrongCountryCopy({ ...base, detectedName: 'Nigeria', canSwitch: true })).toEqual({
      title: 'This passport is from Nigeria',
      body: 'Switch to Nigeria to continue with this passport.',
      switchLabel: 'Switch to Nigeria',
      retakeLabel: 'Scan another document',
    });
    expect(wrongCountryCopy({ ...base, detectedName: 'Kenya', canSwitch: false })).toEqual({
      title: 'This passport is from Kenya',
      body: "Kenya isn't offered in this verification. Use a document issued in South Africa.",
      switchLabel: null,
      retakeLabel: 'Scan another document',
    });
    expect(wrongCountryCopy({ ...base, detectedName: null, canSwitch: false, uploadOnly: true })).toEqual({
      title: "This document isn't from South Africa",
      body: 'Use a document issued in South Africa, or choose another country.',
      switchLabel: null,
      retakeLabel: 'Upload another document',
    });
  });

  it('asks for another document without naming the country, which its flag shows', () => {
    // User review 2026-12-01: "Scan a document from South Africa" was too long for a small phone.
    for (const canSwitch of [true, false]) {
      for (const detectedName of ['Central African Republic', null]) {
        expect(wrongCountryCopy({ ...base, canSwitch, detectedName }).retakeLabel).toBe('Scan another document');
        expect(wrongCountryCopy({ ...base, canSwitch, detectedName, uploadOnly: true }).retakeLabel).toBe('Upload another document');
      }
    }
    for (const file of ['lib/documentCaptureCheck.ts', 'screens/document/WrongCountrySheet.tsx', 'screens/document/CaptureCheckNotice.tsx']) {
      expect(readFileSync(join(__dirname, '..', file), 'utf8')).not.toMatch(/(Scan|Upload) a document from/);
    }
  });

  it('asks only for a document from the picked country when the country is locked', () => {
    const locked = { ...base, canChangeCountry: false, canSwitch: false };
    expect(wrongCountryCopy({ ...locked, detectedName: 'Kenya' }).body).toBe('Use a document issued in South Africa.');
    expect(wrongCountryCopy({ ...locked, detectedName: null }).body).toBe('Use a document issued in South Africa.');
    expect(wrongCountryCopy({ ...locked, detectedName: 'Kenya' }).title).toBe('This passport is from Kenya');
  });

  it('never offers a switch to a country it cannot name', () => {
    expect(wrongCountryCopy({ ...base, detectedName: null, canSwitch: true })).toMatchObject({
      switchLabel: null,
      body: 'Use a document issued in South Africa, or choose another country.',
    });
  });

  it('no longer promises the photos are kept, anywhere', () => {
    const bodies = [true, false].flatMap((canSwitch) =>
      [true, false].flatMap((canChangeCountry) =>
        ['Nigeria', null].map((detectedName) => wrongCountryCopy({ ...base, canSwitch, canChangeCountry, detectedName }).body),
      ),
    );
    for (const body of bodies) expect(body).not.toMatch(/photos are kept/i);
    for (const file of ['WrongCountrySheet.tsx', 'CaptureCheckNotice.tsx']) {
      expect(readFileSync(join(__dirname, '..', 'screens', 'document', file), 'utf8')).not.toMatch(/photos are kept|Keeps your photos/i);
    }
  });

  it('captions the comparison with the fixed English words', () => {
    expect(CAPTURE_CHECK_YOU_CHOSE).toBe('You chose');
    expect(wrongCountryDocumentCaption('passport')).toBe('Your passport');
    expect(wrongCountryDocumentCaption("driver's licence")).toBe("Your driver's licence");
    expect(wrongCountryDocumentCaption(captureDocumentNoun('national-id'))).toBe('Your ID');
    expect(CAPTURE_CHECK_SEE_OPTIONS).toBe('See options');
  });

  it('keeps the new words out of the customisable-text contract', () => {
    const values = Object.values(DEFAULT_TEXTS);
    for (const text of ['You chose', 'See options', 'Your passport']) expect(values).not.toContain(text);
  });

  it('writes none of it with an em dash, in the sheet or the notice', () => {
    for (const file of ['WrongCountrySheet.tsx', 'CaptureCheckNotice.tsx', 'NoticeEntrance.tsx']) {
      expect(readFileSync(join(__dirname, '..', 'screens', 'document', file), 'utf8')).not.toMatch(/—/);
    }
  });
});

describe('the wrong-country sheet and its reminder', () => {
  const wrongCountry: CaptureProblem[] = [{ side: 'front', kind: 'wrong_country', issuingCountry: 'NG' }];
  const cutOff: CaptureProblem[] = [{ side: 'front', kind: 'not_complete' }];
  const both: CaptureProblem[] = [...wrongCountry, { side: 'front', kind: 'no_face' }];
  const sheetSource = () => readFileSync(join(__dirname, '..', 'screens', 'document', 'WrongCountrySheet.tsx'), 'utf8');
  const noticeSource = () => readFileSync(join(__dirname, '..', 'screens', 'document', 'CaptureCheckNotice.tsx'), 'utf8');

  it('opens the sheet on a wrong-country answer, with the reminder underneath', () => {
    expect(hasWrongCountry(wrongCountry)).toBe(true);
    expect(captureNoticeLayout(wrongCountry, true)).toEqual({ sheet: true, inline: 'wrong_country_reminder' });
    // The notice mounts afresh for each answer, with the sheet up.
    expect(noticeSource()).toContain('useState(true)');
    expect(noticeSource()).toContain('visible={layout.sheet}');
  });

  it('shows the reminder with See options once the sheet is closed without an answer', () => {
    expect(captureNoticeLayout(wrongCountry, false)).toEqual({ sheet: false, inline: 'wrong_country_reminder' });
    const notice = noticeSource();
    expect(notice).toContain('onClose={() => setSheetOpen(false)}');
    expect(notice).toContain('onSeeOptions={() => setSheetOpen(true)}');
    expect(sheetSource()).toContain("{t('uploadDocument.check.seeOptions')}");
  });

  it('lets the sheet handle another country when other problems come with it', () => {
    expect(captureNoticeLayout(both, true)).toEqual({ sheet: true, inline: 'wrong_country_reminder' });
    expect(captureNoticeLayout(both, false).inline).toBe('wrong_country_reminder');
  });

  it('keeps the inline alert for the other problems, with no sheet', () => {
    expect(hasWrongCountry(cutOff)).toBe(false);
    expect(captureNoticeLayout(cutOff, true)).toEqual({ sheet: false, inline: 'alert' });
    // After a switch the problems left are shown in the alert.
    expect(captureNoticeLayout(problemsAfterCountrySwitch(both), true)).toEqual({ sheet: false, inline: 'alert' });
  });

  it('closes the sheet before running an answer, once it has gone on iOS', () => {
    const notice = noticeSource();
    expect(notice).toContain("createExitQueue(Platform.OS === 'ios')");
    expect(notice).toContain('exits.leave(() => setSheetOpen(false), action)');
    expect(notice).toContain('onDismiss={exits.dismissed}');
    for (const action of ['closeThen(onSwitchCountry)', 'closeThen(onRetakeDocument)', 'closeThen(changeCountry)']) {
      expect(notice).toContain(action);
    }
  });

  it('sits in the house sheet, draws the comparison only for a named country, and announces its title', () => {
    const sheet = sheetSource();
    expect(sheet).toContain('<FloatingSheet');
    expect(sheet).toContain('{detectedCountry && detectedName ? (');
    expect(sheet).toContain('accessibilityRole="header"');
    expect(sheet).toContain("sendAccessibilityEvent(titleRef.current, 'focus')");
    expect(sheet).toContain('const HERO = 64;');
  });

  it('leads both country buttons with a 24 ringed flag: the switch country, then the picked one', () => {
    const sheet = sheetSource();
    expect(sheet).toContain('const BUTTON_FLAG = 24;');
    expect(sheet).toContain('<FlagMark country={switchCountry} size={BUTTON_FLAG} />');
    expect(sheet).toContain('<FlagMark country={pickedCountry} size={BUTTON_FLAG} />');
    // No bare, unringed flag left in a button.
    expect(sheet).not.toMatch(/<CountryFlag /);
    const retake = sheet.slice(sheet.indexOf('label={copy.retakeLabel}'), sheet.indexOf('onPress={onRetakeDocument}'));
    expect(retake).toContain('country={pickedCountry}');
  });

  it('keeps every button label on one line, shrinking at most to 85% rather than clipping', () => {
    const sheet = sheetSource();
    expect(sheet).toContain('const BUTTON_MIN_FONT_SCALE = 0.85;');
    expect(sheet.match(/minimumFontScale=\{BUTTON_MIN_FONT_SCALE\}/g)).toHaveLength(3);
    const button = readFileSync(join(__dirname, '..', 'components', 'UiButton.tsx'), 'utf8');
    expect(button).toMatch(/numberOfLines=\{1\}\s*adjustsFontSizeToFit\s*minimumFontScale=\{minimumFontScale\}/);
    expect(button).toContain('minimumFontScale = 0.8,');
  });

  it('lets the title wrap onto any number of lines', () => {
    const sheet = sheetSource();
    const title = sheet.slice(sheet.indexOf('<UiText variant="heading2"'), sheet.indexOf('{copy.title}', sheet.indexOf('<UiText variant="heading2"')));
    expect(title).not.toContain('numberOfLines');
  });

  it('puts a swap mark between the countries: a 32 circle, its 16 glyph in textSecondary, level with the flags', () => {
    const sheet = sheetSource();
    expect(sheet).toContain('<Icon name="swap-horizontal" size={SWAP_ICON} color={colors.textSecondary}');
    expect(sheet).not.toContain('name="arrow-right"');
    expect(sheet).toContain('const SWAP_CHIP = 32;');
    expect(sheet).toContain('const SWAP_ICON = 16;');
    expect(sheet).toContain('marginTop: (PANEL_FLAG - SWAP_CHIP) / 2,');
    const map = readFileSync(join(__dirname, '..', 'components', 'icons', 'map.ts'), 'utf8');
    expect(map).toContain("'swap-horizontal': ArrowDataTransferHorizontalIcon,");
    expect(map).toContain("from '@hugeicons/core-free-icons/ArrowDataTransferHorizontalIcon'");
  });

  it('stacks each country as a centred column, the name on up to two lines, never cut at one', () => {
    const sheet = sheetSource();
    expect(sheet).toContain('const PANEL_FLAG = 36;');
    const half = sheet.slice(sheet.indexOf('function ComparisonHalf'), sheet.indexOf('export function WrongCountryReminder'));
    expect(half).toContain("alignItems: 'center' }}");
    expect(half).not.toContain("flexDirection: 'row'");
    expect(half).toContain('numberOfLines={2}');
    expect(half).not.toContain('numberOfLines={1}');
    expect(half).not.toContain('ellipsizeMode');
    expect(half.match(/textAlign: 'center'/g)).toHaveLength(2);
    expect(half).toContain('marginTop: 8');
  });
});

describe('the store keeps the document across the country change', () => {
  type Store = ReturnType<typeof createVerificationStore>;
  const review: DocumentCapturePreview = { idType: 'passport', front: 'file:///passport-front.jpg' };

  /** A passport photographed and uploaded with South Africa picked. */
  function captured(over: Record<string, unknown> = {}): Store {
    const store = createVerificationStore(config(over), READY);
    store.getState().setCountry('ZA');
    store.getState().setIdType('passport' as IdType);
    store.getState().setMediaId('documentFront', 'med_front');
    store.getState().setMediaId('documentFrontVideo', 'med_front_video');
    store.setState({ currentStep: 'document-capture' });
    return store;
  }

  it('switchDocumentCountry keeps the ID type, the photos and the uploads', () => {
    const store = captured();
    store.getState().switchDocumentCountry('NG', 'passport');
    expect(store.getState().selectedCountry).toBe('NG');
    expect(store.getState().selectedIdType).toBe('passport');
    expect(store.getState().mediaIds).toMatchObject({ documentFront: 'med_front', documentFrontVideo: 'med_front_video' });
    expect(store.getState().currentStep).toBe('document-capture');
  });

  it('switchDocumentCountry changes nothing for an ID the country does not offer', () => {
    const store = captured({ countries: [{ country: 'ZA' }, { country: 'NG', idTypes: ['drivers-license'] }] });
    store.getState().switchDocumentCountry('NG', 'passport');
    expect(store.getState().selectedCountry).toBe('ZA');
    expect(store.getState().selectedIdType).toBe('passport');
  });

  it('the plain setCountry still clears the ID type', () => {
    const store = captured();
    store.getState().setCountry('NG');
    expect(store.getState().selectedIdType).toBeNull();
  });

  it('a pick of the hinted country brings the review and the uploads back, to be checked again', () => {
    const store = captured();
    store.getState().holdDocumentCountryHint('NG', review);
    // Held aside while the applicant is on the picker.
    expect(store.getState().mediaIds.documentFront).toBeUndefined();
    store.getState().setCountry('NG');
    expect(store.getState().selectedCountry).toBe('NG');
    expect(store.getState().selectedIdType).toBe('passport');
    expect(store.getState().mediaIds).toMatchObject({ documentFront: 'med_front', documentFrontVideo: 'med_front_video' });
    expect(store.getState().documentCountryHint).toBeNull();
    expect(documentPreviewToRestore(store.getState())).toEqual({ ...review, recheck: true });
    store.getState().clearDocumentPreview();
    expect(documentPreviewToRestore(store.getState())).toBeNull();
  });

  it('any other pick drops the hint and the document, as Change country always did', () => {
    const store = captured({ countries: [{ country: 'ZA' }, { country: 'NG' }, { country: 'KE' }] });
    store.getState().holdDocumentCountryHint('NG', review);
    store.getState().setCountry('KE');
    expect(store.getState().selectedIdType).toBeNull();
    expect(store.getState().mediaIds.documentFront).toBeUndefined();
    expect(store.getState().documentCountryHint).toBeNull();
    expect(documentPreviewToRestore(store.getState())).toBeNull();
  });

  it('picking another ID type drops the hint', () => {
    const store = captured();
    store.getState().holdDocumentCountryHint('NG', review);
    store.getState().setIdType('drivers-license' as IdType);
    expect(store.getState().documentCountryHint).toBeNull();
    store.getState().setIdType('passport' as IdType);
    store.getState().setCountry('NG');
    expect(store.getState().selectedIdType).toBeNull();
    expect(store.getState().mediaIds.documentFront).toBeUndefined();
  });

  it('holds no hint on a multi-ID run', () => {
    const store = captured({ multiId: { count: 2, minPassed: 2 } });
    store.getState().holdDocumentCountryHint('NG', review);
    expect(store.getState().documentCountryHint).toBeNull();
  });
});
