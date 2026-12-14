// ---------------------------------------------------------------------------
// Fixed texts for the tester's "Test result" sheet (components/TestResultSheet)
// and its reminder in the environment banner (components/SandboxBanner), shown
// only in Sandbox and Development when Core offers the card (lib/testResult.ts).
// A tester tool, so not customisable. The same keys and wording as the web and
// Flutter SDKs.
// ---------------------------------------------------------------------------

/** Key to its English wording. */
export const TEST_RESULT_FIXED_TEXTS: Readonly<Record<string, string>> = {
  'testResult.tag': 'For testers',
  'testResult.title': 'Test result',
  'testResult.body': 'Choose how this test verification ends. Every step still runs, and the result is filled with test data.',
  'testResult.option.real': 'Real result',
  'testResult.option.approved': 'Approved',
  'testResult.option.review': 'In review',
  'testResult.option.declined': 'Declined',
  'testResult.indicator': 'Test result: {result}',
  'testResult.change': 'Change test result, now {result}',
};
