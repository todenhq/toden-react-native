import { createTextFn, defaultText } from '../i18n/translate';
import { mapToVerificationError } from '../services/errors';
import { VerificationApiError } from '../services/api';
import { describeCheckError, describeSendError } from '../services/contactErrors';
import { declinedScreenCopy } from '../lib/session-declined';
import { consentLegalNotice, legalNoticeText } from '../screens/consent/legal';
import { validateIdNumber } from '../services/validators';

// ─── Messages built outside the screens read in the flow's language ──────────
//
// Each helper takes the screen's `t`; English stays the default, and a
// language pack's translation reaches the person when one is passed.

const pack = (english: string[]): Record<string, string> =>
  Object.fromEntries(english.map((text) => [text, `FR ${text}`]));

describe('messages in the flow language', () => {
  it('an upload error reads from the pack', () => {
    const english = mapToVerificationError(new VerificationApiError('x', 500), 'upload').message;
    const t = createTextFn(undefined, 'fr', {}, pack([english]));
    expect(mapToVerificationError(new VerificationApiError('x', 500), 'upload', t).message).toBe(`FR ${english}`);
  });

  it('the credits message keeps its amounts in every language', () => {
    const err = new VerificationApiError('x', 402, undefined, { required: 2, balance: 0.5 });
    expect(mapToVerificationError(err, 'verify').message).toBe('Insufficient credits. Required: $2.00, Available: $0.50');
  });

  it('contact errors and the declined screen take t', () => {
    const t = createTextFn(undefined, 'fr', {}, pack([
      describeSendError(new TypeError('offline')),
      describeCheckError(new VerificationApiError('x', 400, 'invalid_code')),
      declinedScreenCopy({ message: null, reasonCode: null, channel: null }).title,
    ]));
    expect(describeSendError(new TypeError('offline'), t)).toMatch(/^FR /);
    expect(describeCheckError(new VerificationApiError('x', 400, 'invalid_code'), t)).toMatch(/^FR /);
    expect(declinedScreenCopy({ message: null, reasonCode: null, channel: null }, t).title).toMatch(/^FR /);
  });

  it('the legal notice keeps its links when translated', () => {
    const input = { isBusiness: false, capturesFace: false, recordsVideo: false, attribution: undefined };
    const english = legalNoticeText(consentLegalNotice(input));
    expect(english).toContain('End User Terms');
    const t = createTextFn(undefined, 'fr', {}, {
      'By tapping Continue, you agree to the {terms} and {privacy}, and consent to your personal data being processed to verify your identity.':
        'FR {terms} {privacy}',
    });
    const kinds = consentLegalNotice(input, t).map((p) => p.kind);
    expect(kinds).toEqual(['text', 'terms', 'text', 'privacy']);
  });

  it('the ID number check words its message through t', () => {
    expect(validateIdNumber('NG', 'nin', '12', defaultText).message).toBe('NIN must be exactly 11 digits');
    expect(validateIdNumber('NG', 'passport', '1', defaultText).message).toBe('Invalid Passport format (e.g. A12345678)');
  });
});
