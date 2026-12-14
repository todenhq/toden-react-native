// ---------------------------------------------------------------------------
// Fixed texts for the biometric consent screen (screens/BiometricConsentScreen
// via lib/biometricConsent.ts), shown before the first face capture when the
// server says the session must ask. Not customisable: the person agrees to
// exactly these words, versioned by BIOMETRIC_CONSENT_TEXT_VERSION, so any
// change to the English needs a new version. The same keys and wording as the
// web and Flutter SDKs.
// ---------------------------------------------------------------------------

/** Key to its English wording. */
export const BIOMETRIC_CONSENT_FIXED_TEXTS: Readonly<Record<string, string>> = {
  'biometricConsent.title': 'Consent to use your face data',
  'biometricConsent.body.collect':
    'To verify your identity, we collect face geometry from your selfie and from the photo on your ID. This is biometric data.',
  'biometricConsent.body.purpose':
    'It is used only to confirm that you are the person on the ID and to detect fraud.',
  'biometricConsent.body.sharing':
    'It is shared with the organisation that asked you to verify, and processed by Toden on its behalf.',
  'biometricConsent.body.retention':
    'It is kept for no longer than {months} months, and deleted sooner once it is no longer needed.',
  'biometricConsent.policyLink': 'Read the biometric data policy',
  'biometricConsent.agreeButton': 'Agree and continue',
};
