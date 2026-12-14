import { VerificationApiError } from '../services/api';
import { defaultText } from '../i18n/translate';
import { deliveryLook, engineErrorText, refusalText } from '../lib/contact-engine-copy';
import { describeInMonorepo, sharedVectors } from './helpers/monorepo';
import { EMPTY_VECTORS, VECTORS, type EngineVectors } from './helpers/contactEngineRows';

// ─── Server message precedence ────────────────────────────────────────────────
//
// For the three engine keys only: a customer override (own language, then
// English), then the server's message, then the SDK default. Every other
// refusal keeps today's describer and ignores `message` (S19 to S21).

const { messages } = sharedVectors<EngineVectors>(VECTORS, EMPTY_VECTORS);

describeInMonorepo('refusal text vectors', () => {
  for (const row of messages) {
    it(row.name, () => {
      expect(
        refusalText({ key: row.key, serverMessage: row.serverMessage, texts: row.texts, language: row.language, t: defaultText }),
      ).toBe(row.text);
    });
  }
});

describe('engine alert copy', () => {
  const copy = { t: defaultText };

  it('a legacy send refusal reads as 4.5.0, server message ignored', () => {
    const err = new VerificationApiError('This email address cannot receive mail.', 400, 'invalid_destination', {
      error: 'invalid_destination',
      reason: 'undeliverable',
      message: 'This email address cannot receive mail.',
    });
    const text = engineErrorText({ key: 'contact.error.invalidDestination', source: 'legacy', serverMessage: null, cause: err }, copy);
    expect(text).toBe('That does not look valid. Please check and try again.');
  });

  it('an engine key outside the three never shows a server message', () => {
    const text = engineErrorText(
      { key: 'contact.error.sendFailed', source: 'engine', serverMessage: 'Provider X failed', cause: null },
      copy,
    );
    expect(text).toBe('We could not send the code. Please try again.');
  });

  it('a customer override beats the server message for engine_unavailable', () => {
    const text = engineErrorText(
      { key: 'contact.error.engineUnavailable', source: 'engine', serverMessage: 'Server words.', cause: null },
      { t: defaultText, texts: { en: { 'contact.error.engineUnavailable': 'Ours.' } }, language: 'en' },
    );
    expect(text).toBe('Ours.');
  });

  it('no error clears the alert', () => {
    expect(engineErrorText(null, copy)).toBeNull();
  });

  it('every delivery state has an icon or the spinner, and a tone', () => {
    expect(deliveryLook('pending')).toEqual({ icon: null, tone: 'muted' });
    expect(deliveryLook('accepted')).toEqual({ icon: 'circle-check', tone: 'success' });
    expect(deliveryLook('unknown')).toEqual({ icon: 'info', tone: 'muted' });
    expect(deliveryLook('failed')).toEqual({ icon: 'alert', tone: 'error' });
  });
});
