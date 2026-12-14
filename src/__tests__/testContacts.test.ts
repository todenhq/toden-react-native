// The tester's "Test data" picker beside the phone and email fields
// (2026-12-13): shown only where the server simulates sends and lists some
// test contacts, its sheet lists the server's rows, and a pick fills the field.
import { readFileSync } from 'fs';
import { join } from 'path';

import { createVerificationApi } from '../services/api';
import {
  TEST_CONTACT_OUTCOME_KEYS,
  pickTestContact,
  selectedTestContact,
  testContactLabel,
  testContactSelected,
  testContactShownValue,
  testContactsControlShown,
  testContactsFrom,
  type TestContact,
} from '../lib/testContacts';
import { TEST_CONTACTS_FIXED_TEXTS } from '../i18n/fixed/testContacts';
import { FIXED_TEXTS } from '../i18n/fixed';
import { defaultText } from '../i18n/translate';

const PHONE: TestContact[] = [
  { value: '+2348021234100', channel: 'phone', country: 'NG', outcome: 'verified', label: 'Verifies first time', tone: 'success' },
  { value: '+2348021234101', channel: 'phone', country: 'NG', outcome: 'whatsapp_undeliverable', label: 'WhatsApp fails, then text message', tone: 'warning' },
  { value: '+2348021234104', channel: 'phone', country: 'NG', outcome: 'not_served', label: 'Number not served', tone: 'danger' },
];
const EMAIL: TestContact[] = [
  { value: 'verified@example.com', channel: 'email', country: null, outcome: 'verified', label: 'Verifies first time', tone: 'success' },
  { value: 'bounce@example.com', channel: 'email', country: null, outcome: 'undeliverable', label: 'Bounces', tone: 'danger' },
];

const source = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');

describe('where the Test data control shows', () => {
  it('shows in Sandbox and Development when the server lists any', () => {
    for (const environment of ['SANDBOX', 'DEVELOPMENT']) {
      expect(testContactsControlShown({ environment, testContacts: PHONE })).toBe(true);
      expect(testContactsControlShown({ environment, testContacts: EMAIL })).toBe(true);
    }
  });

  it('is never shown in Production, with no environment, or with no rows', () => {
    for (const environment of ['PRODUCTION', undefined, null]) {
      expect(testContactsControlShown({ environment, testContacts: PHONE })).toBe(false);
    }
    expect(testContactsControlShown({ environment: 'SANDBOX', testContacts: [] })).toBe(false);
  });

  it('sits at the end of the field label row, decided by the helper, for both fields', () => {
    const hook = source('screens/useContactTestData.tsx');
    expect(hook).toContain('testContactsControlShown({ environment, testContacts })');
    expect(hook).toContain('useFlowState((s) => s.serverConfig.environment)');
    expect(hook).toContain('useTestContacts(channel, dialCountry)');
    expect(hook).toContain('onCountryChange: setDialCountry');
    const field = source('screens/ContactDestinationField.tsx');
    expect(field).toContain('labelAccessory={testData.accessory}');
    expect(field).toContain('{testData.accessory}');
    expect(field).toContain('testData.onCountryChange(country);');
  });
});

describe('the texts', () => {
  it('are the fixed keys and wording shared by all three SDKs', () => {
    expect(TEST_CONTACTS_FIXED_TEXTS).toEqual({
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
    });
    for (const [key, text] of Object.entries(TEST_CONTACTS_FIXED_TEXTS)) expect(FIXED_TEXTS[key]).toBe(text);
    for (const text of Object.values(TEST_CONTACTS_FIXED_TEXTS)) expect(text).not.toMatch(/—/);
  });

  it('has a text for every outcome, in the order the server lists them', () => {
    expect(Object.keys(TEST_CONTACT_OUTCOME_KEYS.phone)).toEqual([
      'verified', 'whatsapp_undeliverable', 'sms_fallback_refused', 'delivery_unknown', 'not_served', 'send_limit', 'wrong_code',
    ]);
    expect(Object.keys(TEST_CONTACT_OUTCOME_KEYS.email)).toEqual(['verified', 'undeliverable', 'send_failed', 'wrong_code', 'send_limit']);
    for (const keys of Object.values(TEST_CONTACT_OUTCOME_KEYS)) {
      for (const key of Object.values(keys)) expect(TEST_CONTACTS_FIXED_TEXTS[key]).toBeTruthy();
    }
  });
});

describe('a row', () => {
  it('is labelled through the SDK text for its channel and outcome, else the server label', () => {
    expect(testContactLabel(PHONE[1]!, defaultText)).toBe('WhatsApp fails, then text message');
    expect(testContactLabel(EMAIL[1]!, defaultText)).toBe('Bounces');
    expect(testContactLabel({ ...PHONE[0]!, outcome: 'carrier_blocked', label: 'Carrier blocks it' }, defaultText)).toBe('Carrier blocks it');
    // An email outcome name is not a phone one.
    expect(testContactLabel({ ...PHONE[0]!, outcome: 'undeliverable', label: 'Server label' }, defaultText)).toBe('Server label');
    expect(testContactLabel({ ...PHONE[0]!, outcome: 'toString', label: 'Server label' }, defaultText)).toBe('Server label');
  });

  it('shows a number in international format, an address as it is', () => {
    expect(testContactShownValue(PHONE[0]!)).toBe('+234 802 123 4100');
    expect(testContactShownValue({ ...PHONE[0]!, value: 'not a number' })).toBe('not a number');
    expect(testContactShownValue(EMAIL[0]!)).toBe('verified@example.com');
  });
});

describe('the server list', () => {
  it('keeps only well-formed rows of the channel asked for', () => {
    const body = {
      testContacts: [
        ...PHONE,
        EMAIL[0],
        { ...PHONE[0], tone: 'pink' },
        { ...PHONE[0], value: '' },
        { ...PHONE[0], value: 42 },
        { ...PHONE[0], outcome: undefined },
        { ...PHONE[0], label: null },
        { ...PHONE[0], country: 7 },
        null,
      ],
    };
    expect(testContactsFrom(body, 'phone')).toEqual(PHONE);
    expect(testContactsFrom(body, 'email')).toEqual([EMAIL[0]]);
  });

  it('gives nothing for a body without a list', () => {
    expect(testContactsFrom(undefined, 'phone')).toEqual([]);
    expect(testContactsFrom({ error: 'test_contacts_not_available' }, 'email')).toEqual([]);
    expect(testContactsFrom({ testContacts: 'x' }, 'email')).toEqual([]);
  });

  it('reads a missing email country as null', () => {
    const { country: _country, ...row } = EMAIL[0]!;
    expect(testContactsFrom({ testContacts: [row] }, 'email')).toEqual([EMAIL[0]]);
  });

  const withFetch = async (response: () => Response, run: (fetchMock: jest.Mock) => Promise<void>) => {
    const realFetch = globalThis.fetch;
    const fetchMock = jest.fn(async () => response());
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    try {
      await run(fetchMock);
    } finally {
      globalThis.fetch = realFetch;
    }
  };

  it('asks for phone numbers of the dial-code country, and for emails without one', async () => {
    await withFetch(
      () => new Response(JSON.stringify({ testContacts: [...PHONE, ...EMAIL] }), { status: 200 }),
      async (fetchMock) => {
        const api = createVerificationApi('https://api.test', 'pk_test_x');
        expect(await api.sandboxTestContacts('phone', 'NG')).toEqual(PHONE);
        expect(await api.sandboxTestContacts('email')).toEqual(EMAIL);
        const urls = fetchMock.mock.calls.map((call) => (call as unknown as [string])[0]);
        expect(urls).toEqual([
          'https://api.test/api/v1/sandbox/test-contacts?channel=phone&country=NG',
          'https://api.test/api/v1/sandbox/test-contacts?channel=email',
        ]);
      },
    );
  });

  it('fails outside Sandbox and Development, which the hook reads as no test data', async () => {
    await withFetch(
      () => new Response(JSON.stringify({ error: 'test_contacts_not_available' }), { status: 404 }),
      async () => {
        const api = createVerificationApi('https://api.test', 'pk_live_x');
        await expect(api.sandboxTestContacts('email')).rejects.toBeTruthy();
      },
    );
  });
});

describe('the selected test contact', () => {
  it('is the same digits for a phone, however the number is written', () => {
    expect(testContactSelected(PHONE[0]!, '+2348021234100')).toBe(true);
    expect(testContactSelected(PHONE[0]!, '+234 802 123 4100')).toBe(true);
    expect(testContactSelected(PHONE[0]!, '+2348021234101')).toBe(false);
    expect(testContactSelected(PHONE[0]!, '')).toBe(false);
    expect(testContactSelected(PHONE[0]!, null)).toBe(false);
    expect(testContactSelected({ ...PHONE[0]!, value: '+' }, '+')).toBe(false);
  });

  it('is the same address for an email, case and outer spaces aside', () => {
    expect(testContactSelected(EMAIL[1]!, '  Bounce@Example.com ')).toBe(true);
    expect(testContactSelected(EMAIL[1]!, 'bounce@example.org')).toBe(false);
    expect(testContactSelected(EMAIL[1]!, undefined)).toBe(false);
  });

  it('finds the row the field holds, else none', () => {
    expect(selectedTestContact(PHONE, '+234 802 123 4104')?.outcome).toBe('not_served');
    expect(selectedTestContact(EMAIL, 'VERIFIED@example.com')?.outcome).toBe('verified');
    expect(selectedTestContact(PHONE, '+2348000000000')).toBeNull();
    expect(selectedTestContact(EMAIL, '')).toBeNull();
  });
});

describe('a pick', () => {
  it('fills the field, closes the sheet, then returns focus, and sends nothing', () => {
    const calls: string[] = [];
    pickTestContact(PHONE[2]!, {
      fill: (row) => calls.push(`fill ${row.value} ${row.country}`),
      close: () => calls.push('close'),
      refocus: () => calls.push('refocus'),
    });
    expect(calls).toEqual(['fill +2348021234104 NG', 'close', 'refocus']);
  });

  it('sets the phone field from the row and makes it sendable', () => {
    const field = source('screens/useContactTestData.tsx');
    expect(field).toContain('phoneField.current?.fill(row.value, row.country);');
    expect(field).toContain('onPhoneChange({ e164: row.value, isValid: true });');
    expect(field).toContain('if (isEmail) return onEmailChange(row.value);');
    const input = source('components/PhoneNumberInput.tsx');
    expect(input).toContain('useImperativeHandle(handleRef');
    expect(input).toContain('countryListener.current?.(country);');
  });
});
