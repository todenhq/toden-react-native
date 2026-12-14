// ---------------------------------------------------------------------------
// Fixed texts for the tester's "Test data" control beside the phone and email
// fields and its "Test numbers" / "Test emails" sheet
// (components/TestContactsPicker), shown only in Sandbox and Development
// (lib/testContacts.ts). A tester tool, so not customisable. One label per
// delivery outcome the server publishes; any other outcome shows the server's.
// The same keys and wording as the web and Flutter SDKs.
// ---------------------------------------------------------------------------

/** Key to its English wording. */
export const TEST_CONTACTS_FIXED_TEXTS: Readonly<Record<string, string>> = {
  'testContacts.control': 'Test data',
  'testContacts.body': 'Pick the outcome to simulate',
  'testContacts.phone.title': 'Test numbers',
  'testContacts.email.title': 'Test emails',
  'testContacts.phone.outcome.verified': 'Verifies first time',
  'testContacts.phone.outcome.whatsappUndeliverable': 'WhatsApp fails, then text message',
  'testContacts.phone.outcome.smsFallbackRefused': 'WhatsApp and text message fail',
  'testContacts.phone.outcome.deliveryUnknown': 'Delivery unknown',
  'testContacts.phone.outcome.notServed': 'Number not served',
  'testContacts.phone.outcome.sendLimit': 'Send limit reached',
  'testContacts.phone.outcome.wrongCode': 'Every code is wrong',
  'testContacts.email.outcome.verified': 'Verifies first time',
  'testContacts.email.outcome.undeliverable': 'Bounces',
  'testContacts.email.outcome.sendFailed': 'Send fails',
  'testContacts.email.outcome.wrongCode': 'Every code is wrong',
  'testContacts.email.outcome.sendLimit': 'Send limit reached',
};
