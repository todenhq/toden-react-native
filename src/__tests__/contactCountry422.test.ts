import { VerificationApiError } from '../services/api';
import { describeSendError } from '../services/contactErrors';
import { sendRefusalError } from '../lib/contact-engine-refusals';
import type { EngineAnswer } from '../lib/contact-engine-answer';

// Core answers 422 `phone_country_not_supported` for a country it cannot text.
const BODY = { error: 'phone_country_not_supported', message: "We can't send a text message code to numbers in this country yet. Please verify another way." };
const clock = { date: null, retryAfter: null, receivedAtMs: 0 };
const refused = (status: number): EngineAnswer => ({
  kind: 'http',
  status,
  body: BODY,
  clock,
  error: new VerificationApiError(BODY.message, status, BODY.error, BODY),
});

describe('an unpriced phone country (422)', () => {
  it("shows the country copy with Core's sentence on the phone step", () => {
    const error = sendRefusalError(refused(422), { previewMode: false, contactChannel: 'phone' });
    expect(error).toMatchObject({ key: 'contact.error.countryNotSupported', source: 'engine', serverMessage: BODY.message });
  });

  it('the legacy describer words it as the country copy too', () => {
    const err = new VerificationApiError(BODY.message, 422, BODY.error, BODY);
    expect(describeSendError(err)).toBe('Phone verification is not available for numbers in this country yet.');
  });
});
