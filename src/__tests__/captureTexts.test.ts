import { createTextFn } from '../i18n/translate';
import { CAPTURE_FIXED_TEXTS } from '../i18n/fixed/capture';
import { documentName, shortDocumentLabel, translatedIdTypeDefinition } from '../config/idTypes';
import { documentHintText } from '../capture/hints';
import { nfcSheetMessage, nfcStageLabel } from '../emrtd/stages';
import { readErrorMessage } from '../screens/nfc/readErrorMessage';
import { captureRetakeLabel, wrongCountryCopy } from '../lib/documentCaptureCheck';
import { documentReviewCopy } from '../components/documentReviewCopy';
import { uploadSizeError } from '../config/uploadLimits';

// The capture texts read through t(): in English they read as before; in
// another language each comes from the language pack, placeholders filled.

/** A pack that marks every capture text, so a translated read is visible. */
const pack = Object.fromEntries(Object.values(CAPTURE_FIXED_TEXTS).map((text) => [text, `«${text}»`]));
const fr = createTextFn(undefined, 'fr', {}, pack);

describe('capture texts in another language', () => {
  it('names the documents this SDK names, and leaves a server name alone', () => {
    expect(documentName('International Passport')).toBe('International Passport');
    expect(documentName('International Passport', fr)).toBe('«International Passport»');
    expect(documentName('Carte consulaire', fr)).toBe('Carte consulaire');
    expect(shortDocumentLabel('passport', 'International Passport', fr)).toBe('«Passport»');
    const def = translatedIdTypeDefinition(
      { key: 'tax-id', label: 'Tax ID', inputLabel: 'NIN', requiresDocumentCapture: false },
      fr,
    );
    expect(def.label).toBe('«Tax ID»');
    // A bare acronym reads as its translated full name in another language.
    expect(def.inputLabel).toBe('«National Identification Number (NIN)»');
  });

  it('fills the document into the camera hints', () => {
    expect(documentHintText('searching', 'passport')).toBe('Point the camera at your passport');
    expect(documentHintText('searching', 'passeport', fr)).toBe('«Point the camera at your passeport»');
  });

  it('keeps the line break and the progress on the iOS chip sheet', () => {
    expect(nfcSheetMessage('readingPhoto', 'passport', fr)).toBe('«Reading your photo. Keep holding…\n85% done»');
    expect(nfcStageLabel('readingPhoto', fr)).toBe('«Reading photo»');
  });

  it('translates a failed chip read', () => {
    expect(readErrorMessage(new Error('Code=203'), undefined, fr)).toBe(
      '«The NFC reader is busy. Wait a moment and try again.»',
    );
  });

  it('translates the capture check and the review', () => {
    expect(captureRetakeLabel('back', true, fr)).toBe('«Replace back»');
    expect(
      wrongCountryCopy(
        { noun: 'passport', pickedName: 'Ghana', detectedName: 'Nigeria', canSwitch: true, canChangeCountry: true, uploadOnly: false },
        fr,
      ).switchLabel,
    ).toBe('«Switch to Nigeria»');
    expect(documentReviewCopy('upload', true, fr).redoAccessibility('front')).toBe('«Replace the front photo»');
  });

  it('translates the upload limits', () => {
    expect(uploadSizeError('image/jpeg', 6 * 1024 * 1024, fr)).toBe('«Image is too large (max 5 MB).»');
  });
});
