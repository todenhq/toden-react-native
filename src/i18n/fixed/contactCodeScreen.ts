// ---------------------------------------------------------------------------
// Fixed texts of the contact step's code screen, phone and email
// (screens/ContactCodeStep.tsx, lib/contact-code-screen.ts), laid out as the
// chip intro is (user, 2026-12-13, React Native): the title with the code's
// length, where to look, the Sandbox and Development test-mode callout, the
// card saying where the code went (with Change) and keeping it private, and
// the confirmed line. Not customisable; an organisation's own
// `contact.*.codeSent` text still wins over the line under the title.
// ---------------------------------------------------------------------------

/** Key to its English wording. */
export const CONTACT_CODE_SCREEN_FIXED_TEXTS: Readonly<Record<string, string>> = {
  'contact.codeScreen.enterCode': 'Enter the {codeLength}-digit code',
  'contact.codeScreen.enterCodeAlphanumeric': 'Enter the {codeLength}-character code',
  'contact.codeScreen.hintWhatsapp': 'Open WhatsApp to find your code.',
  'contact.codeScreen.hintSms': 'Check your messages for your code.',
  'contact.codeScreen.hintEmail': 'Check your inbox and spam folder.',
  'contact.codeScreen.testModeTitle': 'Test mode',
  'contact.codeScreen.testModeBody': 'Use {code}. No real code was sent.',
  'contact.codeScreen.sentOnWhatsapp': 'Sent on WhatsApp',
  'contact.codeScreen.sentBySms': 'Sent by SMS',
  'contact.codeScreen.sentByEmail': 'Sent by email',
  'contact.codeScreen.change': 'Change',
  'contact.codeScreen.changePhone': 'Change phone number',
  'contact.codeScreen.changeEmail': 'Change email address',
  'contact.codeScreen.privateTitle': 'Keep this code private',
  'contact.codeScreen.privateCompany': 'No one from Toden or {company} will ask for it.',
  'contact.codeScreen.privateNoCompany': 'Don’t share it with anyone.',
  'contact.codeScreen.verifiedPhone': 'Number confirmed',
  'contact.codeScreen.verifiedEmail': 'Email confirmed',
};
