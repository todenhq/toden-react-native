import { VerificationApiError } from '../services/api';
import { consentAllowsSilentCapture, isMissingConsentRoute } from '../lib/silentCaptureConsent';

// The silent front-camera frame on the document review is a face capture, so
// it is taken only when biometric consent allows it.

const body = { sessionId: 'ses_example', step: 'selfie' as const };
const answer = (raw: unknown) => ({ check: jest.fn(async () => raw), agreedInFlow: false });
const failing = (err: unknown) => ({ check: jest.fn(async () => { throw err; }), agreedInFlow: false });

describe('silent capture and biometric consent', () => {
  describe('with the switch off or consent not required: as before', () => {
    it('takes the frame when the server asks nothing (switch off)', async () => {
      await expect(consentAllowsSilentCapture(body, answer({ show: false, status: null, trigger: null, policyUrl: null, retentionMonths: null }))).resolves.toBe(true);
    });
    it('takes the frame when no trigger applied', async () => {
      await expect(consentAllowsSilentCapture(body, answer({ show: false, status: 'not_required', trigger: null, policyUrl: null, retentionMonths: 36 }))).resolves.toBe(true);
    });
    it('takes the frame once consent was given', async () => {
      await expect(consentAllowsSilentCapture(body, answer({ show: false, status: 'given', trigger: 'ip_state', policyUrl: null, retentionMonths: 36 }))).resolves.toBe(true);
    });
    it('takes the frame from an older server that has no consent check', async () => {
      const notFound = new VerificationApiError('Not found', 404);
      expect(isMissingConsentRoute(notFound)).toBe(true);
      await expect(consentAllowsSilentCapture(body, failing(notFound))).resolves.toBe(true);
    });
    it('takes the frame without asking when the person already agreed in this flow', async () => {
      const deps = { check: jest.fn(), agreedInFlow: true };
      await expect(consentAllowsSilentCapture(body, deps)).resolves.toBe(true);
      expect(deps.check).not.toHaveBeenCalled();
    });
  });

  describe('with consent required and not given, or not known: no face capture', () => {
    it('skips the frame when the server asks for consent', async () => {
      await expect(consentAllowsSilentCapture(body, answer({ show: true, status: 'pending', trigger: 'ip_unknown', policyUrl: null, retentionMonths: 36 }))).resolves.toBe(false);
    });
    it('skips the frame when no answer came', async () => {
      await expect(consentAllowsSilentCapture(body, failing(new VerificationApiError('Server error', 500)))).resolves.toBe(false);
      await expect(consentAllowsSilentCapture(body, failing(new TypeError('Network request failed')))).resolves.toBe(false);
      await expect(consentAllowsSilentCapture(body, failing(new VerificationApiError('declined', 409, 'session_declined')))).resolves.toBe(false);
      await expect(consentAllowsSilentCapture(body, answer({ unexpected: true }))).resolves.toBe(false);
    });
    it('skips the frame when the answer is too slow', async () => {
      const deps = { check: jest.fn(() => new Promise((resolve) => setTimeout(() => resolve({ show: false }), 50))), agreedInFlow: false, timeoutMs: 5 };
      await expect(consentAllowsSilentCapture(body, deps)).resolves.toBe(false);
    });
  });
});
