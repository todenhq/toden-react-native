// The tester's "Test data" picker beside the phone and email fields
// (2026-12-13): a small control at the end of the field's label row opens a
// sheet of test numbers or test emails, one per delivery outcome, and picking
// one fills the field. Nothing is sent until the person presses Send. The list
// is the server's (`GET /sandbox/test-contacts`), answered in Sandbox and
// Development only, so the control is never drawn in Production. The
// environment is the server's (`serverConfig.environment`), never the key
// prefix. The same rules as the ID step's test IDs (lib/testIds.ts) and as the
// web and Flutter SDKs (lib/test-contacts.ts, config/test_contacts.dart).

import { parsePhoneNumberFromString } from 'libphonenumber-js/min';

import { testIdsOffered, type TestIdTone } from './testIds';

/** The field a test contact goes into. */
export type TestContactChannel = 'phone' | 'email';

/** How an outcome reads at a glance; the same three tones as a test ID. */
export type TestContactTone = TestIdTone;

/** One published test contact, as the server lists it. */
export interface TestContact {
  /** Phone: E.164 (`+2348021234100`). Email: the address. */
  value: string;
  channel: TestContactChannel;
  /** Phone: the number's ISO-2 country. Email: null. */
  country: string | null;
  /** The delivery outcome it gives, translated through `testContacts.<channel>.outcome.<key>`. */
  outcome: string;
  /** The server's English label, for an outcome this SDK has no text for. */
  label: string;
  tone: TestContactTone;
}

/**
 * The outcomes this SDK has its own words for, per channel, each to its text
 * key, in the order the server lists them. Any other outcome shows the server's label.
 */
export const TEST_CONTACT_OUTCOME_KEYS: Readonly<Record<TestContactChannel, Readonly<Record<string, string>>>> = {
  phone: {
    verified: 'testContacts.phone.outcome.verified',
    whatsapp_undeliverable: 'testContacts.phone.outcome.whatsappUndeliverable',
    sms_fallback_refused: 'testContacts.phone.outcome.smsFallbackRefused',
    delivery_unknown: 'testContacts.phone.outcome.deliveryUnknown',
    not_served: 'testContacts.phone.outcome.notServed',
    send_limit: 'testContacts.phone.outcome.sendLimit',
    wrong_code: 'testContacts.phone.outcome.wrongCode',
  },
  email: {
    verified: 'testContacts.email.outcome.verified',
    undeliverable: 'testContacts.email.outcome.undeliverable',
    send_failed: 'testContacts.email.outcome.sendFailed',
    wrong_code: 'testContacts.email.outcome.wrongCode',
    send_limit: 'testContacts.email.outcome.sendLimit',
  },
};

/** The sheet's title key per channel: "Test numbers", "Test emails". */
export const TEST_CONTACT_TITLE_KEYS: Readonly<Record<TestContactChannel, string>> = {
  phone: 'testContacts.phone.title',
  email: 'testContacts.email.title',
};

/**
 * PURE. Whether the "Test data" control is drawn: the server environment
 * simulates sends (Sandbox, Development) and listed at least one test contact.
 */
export function testContactsControlShown(input: {
  environment: string | null | undefined;
  testContacts: readonly TestContact[];
}): boolean {
  return testIdsOffered(input.environment) && input.testContacts.length > 0;
}

/** PURE. A row's label: this SDK's text for the outcome, else the server's own. */
export function testContactLabel(row: TestContact, t: (key: string) => string): string {
  const keys = TEST_CONTACT_OUTCOME_KEYS[row.channel];
  const key = Object.prototype.hasOwnProperty.call(keys, row.outcome) ? keys[row.outcome] : undefined;
  return key ? t(key) : row.label;
}

const TONES: readonly string[] = ['success', 'warning', 'danger'];

/**
 * PURE. Only well-formed rows of the channel asked for, so a bad row never
 * breaks the sheet and a phone list never fills the email field.
 */
export function testContactsFrom(body: unknown, channel: TestContactChannel): TestContact[] {
  const list = (body as { testContacts?: unknown } | null)?.testContacts;
  if (!Array.isArray(list)) return [];
  return list.filter(
    (row): row is TestContact =>
      typeof row?.value === 'string' &&
      row.value.trim() !== '' &&
      row.channel === channel &&
      (row.country === null || row.country === undefined || typeof row.country === 'string') &&
      typeof row.outcome === 'string' &&
      typeof row.label === 'string' &&
      TONES.includes(row.tone),
  ).map((row) => ({ ...row, country: row.country ?? null }));
}

/** Digits only: how a phone field's value and a test number are compared. */
const digits = (value: string) => value.replace(/\D/g, '');

/**
 * PURE. Whether `row` is the contact already in the field (its row shows
 * selected). Phone: the same digits of E.164. Email: the same address, case
 * and outer spaces aside.
 */
export function testContactSelected(row: TestContact, value: string | null | undefined): boolean {
  if (!value) return false;
  if (row.channel === 'phone') return digits(row.value) !== '' && digits(row.value) === digits(value);
  const address = row.value.trim().toLowerCase();
  return address !== '' && address === value.trim().toLowerCase();
}

/** PURE. The test contact already in the field, if any: the control then shows its outcome. */
export function selectedTestContact(rows: readonly TestContact[], value: string | null | undefined): TestContact | null {
  return rows.find((row) => testContactSelected(row, value)) ?? null;
}

/**
 * PURE. The value as the sheet shows it. Phone: the international format
 * ("+234 802 123 4100"), or the raw value when it cannot be parsed. Email: as is.
 */
export function testContactShownValue(row: TestContact): string {
  if (row.channel !== 'phone') return row.value;
  return parsePhoneNumberFromString(row.value)?.formatInternational() ?? row.value;
}

/**
 * Picking a row: the field takes the value (phone: its country and number),
 * the sheet closes, and focus goes back to the field. Nothing is sent.
 */
export function pickTestContact(
  row: TestContact,
  actions: { fill: (row: TestContact) => void; close: () => void; refocus: () => void },
): void {
  actions.fill(row);
  actions.close();
  actions.refocus();
}
