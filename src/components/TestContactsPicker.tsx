import React from 'react';

import {
  TEST_CONTACT_TITLE_KEYS,
  pickTestContact,
  selectedTestContact,
  testContactLabel,
  testContactShownValue,
  type TestContact,
  type TestContactChannel,
} from '../lib/testContacts';
import type { TextFn } from '../i18n/types';
import { useText } from '../i18n/useText';
import { TestDataControl, TestDataSheetBody, type TestDataRow, type TestDataSheetContent } from './TestDataPicker';

// ---------------------------------------------------------------------------
// The tester's "Test data" control at the end of the phone or email field's
// label row (lib/testContacts.ts), and its "Test numbers" / "Test emails"
// sheet: the shared control and sheet (TestDataPicker) with one row per
// delivery outcome. A number shows at the end in tabular monospace, as a test
// ID does; an address is long, so it shows under the label. Picking a row
// fills the field, closes the sheet and puts focus back in the field; nothing
// is sent. The same as the web and Flutter SDKs.
// ---------------------------------------------------------------------------

const rowKey = (row: TestContact) => `${row.outcome}-${row.value}`;

/** The sheet for these test contacts, the one in the field selected. */
export function testContactsSheet(
  channel: TestContactChannel,
  testContacts: readonly TestContact[],
  value: string | null | undefined,
  t: TextFn,
): TestDataSheetContent {
  const rows: TestDataRow[] = testContacts.map((row) => {
    const label = testContactLabel(row, t);
    const shown = testContactShownValue(row);
    return { key: rowKey(row), tone: row.tone, label, value: shown, spoken: `${label}, ${shown}` };
  });
  const current = selectedTestContact(testContacts, value);
  return {
    title: t(TEST_CONTACT_TITLE_KEYS[channel]),
    body: t('testContacts.body'),
    rows,
    selectedKey: current ? rowKey(current) : null,
    valuePlacement: channel === 'email' ? 'caption' : 'trailing',
  };
}

export function TestContactsControl({
  channel,
  testContacts,
  onFill,
  focusField,
  value,
}: {
  channel: TestContactChannel;
  /** The server's rows, already known to be offered (testContactsControlShown). */
  testContacts: readonly TestContact[];
  /** Puts the picked contact in the field (phone: its country and number). */
  onFill: (row: TestContact) => void;
  /** Moves focus back to the field. */
  focusField: () => void;
  /** What the field holds now (phone: E.164): its test contact's row shows selected. */
  value?: string | null;
}): React.ReactElement {
  const t = useText();
  const current = selectedTestContact(testContacts, value);
  return (
    <TestDataControl
      controlLabel={t('testContacts.control')}
      current={current ? { label: testContactLabel(current, t), tone: current.tone } : null}
      testID="test-contacts-control"
      sheet={testContactsSheet(channel, testContacts, value, t)}
      focusField={focusField}
      onPick={(key, sheet) => {
        const row = testContacts.find((r) => rowKey(r) === key);
        if (row) pickTestContact(row, { fill: onFill, ...sheet });
      }}
    />
  );
}

/** The sheet's content on its own: its opening and one row per test contact. */
export function TestContactsSheetBody({
  channel,
  testContacts,
  value,
  onPick,
}: {
  channel: TestContactChannel;
  testContacts: readonly TestContact[];
  value?: string | null;
  onPick: (row: TestContact) => void;
}): React.ReactElement {
  const t = useText();
  return (
    <TestDataSheetBody
      {...testContactsSheet(channel, testContacts, value, t)}
      onPick={(key) => {
        const row = testContacts.find((r) => rowKey(r) === key);
        if (row) onPick(row);
      }}
    />
  );
}
