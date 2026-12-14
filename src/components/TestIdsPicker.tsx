import React from 'react';

import { pickTestId, selectedTestId, testIdLabel, type SandboxTestId } from '../lib/testIds';
import type { TextFn } from '../i18n/types';
import { useText } from '../i18n/useText';
import { TestDataControl, TestDataSheetBody, type TestDataRow, type TestDataSheetContent } from './TestDataPicker';

// ---------------------------------------------------------------------------
// The tester's "Test data" control at the end of the ID number field's label
// row (lib/testIds.ts), and its "Test IDs" sheet: the shared control and sheet
// (TestDataPicker) with one row per outcome, the number at the end in tabular
// monospace. Picking a row fills the field, closes the sheet and puts focus
// back in the field; nothing is submitted. The same as the web and Flutter SDKs.
// ---------------------------------------------------------------------------

const rowKey = (row: SandboxTestId) => `${row.outcome}-${row.number}`;

/** The sheet for these test IDs, the one in the field selected. */
function testIdsSheet(testIds: readonly SandboxTestId[], value: string | null | undefined, t: TextFn): TestDataSheetContent {
  const rows: TestDataRow[] = testIds.map((row) => {
    const label = testIdLabel(row, t);
    return { key: rowKey(row), tone: row.tone, label, value: row.number, spoken: `${label}, ${row.number}` };
  });
  const current = selectedTestId(testIds, value);
  return { title: t('testIds.title'), body: t('testIds.body'), rows, selectedKey: current ? rowKey(current) : null };
}

export function TestIdsControl({
  testIds,
  onFill,
  focusField,
  value,
}: {
  /** The server's rows, already known to be offered (testIdsControlShown). */
  testIds: readonly SandboxTestId[];
  /** Puts the picked number in the field, as typing it would. */
  onFill: (value: string) => void;
  /** Moves focus back to the field. */
  focusField: () => void;
  /** What the field holds now: its test ID's row shows selected. */
  value?: string | null;
}): React.ReactElement {
  const t = useText();
  const current = selectedTestId(testIds, value);
  return (
    <TestDataControl
      controlLabel={t('testIds.control')}
      current={current ? { label: testIdLabel(current, t), tone: current.tone } : null}
      testID="test-ids-control"
      sheet={testIdsSheet(testIds, value, t)}
      focusField={focusField}
      onPick={(key, sheet) => {
        const row = testIds.find((r) => rowKey(r) === key);
        if (row) pickTestId(row, { fill: onFill, ...sheet });
      }}
    />
  );
}

/** The sheet's content: its opening and one row per test ID. */
export function TestIdsSheetBody({
  testIds,
  value,
  onPick,
}: {
  testIds: readonly SandboxTestId[];
  /** What the field holds now: that test ID's row is the selected one. */
  value?: string | null;
  onPick: (row: SandboxTestId) => void;
}): React.ReactElement {
  const t = useText();
  return (
    <TestDataSheetBody
      {...testIdsSheet(testIds, value, t)}
      onPick={(key) => {
        const row = testIds.find((r) => rowKey(r) === key);
        if (row) onPick(row);
      }}
    />
  );
}
