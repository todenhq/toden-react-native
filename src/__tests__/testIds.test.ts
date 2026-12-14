// The tester's "Test data" picker beside a number-only ID field (2026-12-12):
// shown only where the server simulates test IDs and lists some for the ID
// type, its sheet lists the server's rows, and a pick fills the field.
import { readFileSync } from 'fs';
import { join } from 'path';

import { createVerificationApi } from '../services/api';
import {
  TEST_ID_OUTCOME_KEYS,
  pickTestId,
  sandboxTestIdsFrom,
  testIdLabel,
  testIdsControlShown,
  testIdsOffered,
  testIdSelected,
  selectedTestId,
  type SandboxTestId,
} from '../lib/testIds';
import { TEST_IDS_FIXED_TEXTS } from '../i18n/fixed/testIds';
import { defaultText } from '../i18n/translate';

const ROWS: SandboxTestId[] = [
  { number: '00000000001', outcome: 'verified', label: 'Verified', tone: 'success' },
  { number: '00000000002', outcome: 'not_found', label: 'Not found', tone: 'warning' },
  { number: '00000000004', outcome: 'selfie_mismatch', label: 'Selfie mismatch', tone: 'danger' },
];

const source = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');

describe('where the Test data control shows', () => {
  it('is offered only where the server simulates test IDs', () => {
    expect(testIdsOffered('SANDBOX')).toBe(true);
    expect(testIdsOffered('DEVELOPMENT')).toBe(true);
    for (const environment of ['PRODUCTION', undefined, null]) expect(testIdsOffered(environment)).toBe(false);
  });

  it('shows for a number-only ID with test IDs in Sandbox and Development', () => {
    for (const environment of ['SANDBOX', 'DEVELOPMENT']) {
      expect(testIdsControlShown({ environment, numberOnly: true, testIds: ROWS })).toBe(true);
    }
  });

  it('is never shown in Production', () => {
    expect(testIdsControlShown({ environment: 'PRODUCTION', numberOnly: true, testIds: ROWS })).toBe(false);
    expect(testIdsControlShown({ environment: undefined, numberOnly: true, testIds: ROWS })).toBe(false);
  });

  it('is not shown for a document ID or with no rows', () => {
    expect(testIdsControlShown({ environment: 'SANDBOX', numberOnly: false, testIds: ROWS })).toBe(false);
    expect(testIdsControlShown({ environment: 'SANDBOX', numberOnly: true, testIds: [] })).toBe(false);
  });

  it('sits at the end of the ID number label row, decided by the helper', () => {
    const step = source('screens/IdInputStep.tsx');
    expect(step).toContain('testIdsControlShown({ environment, numberOnly, testIds })');
    expect(step).toContain('labelAccessory={');
    expect(step).toContain('onFill={handleChange}');
    expect(source('components/UiInput.tsx')).toContain('{labelAccessory}');
  });
});

describe('the Test IDs sheet', () => {
  it('lists the server rows, each with its label, its number and its tint', () => {
    // The shared sheet (components/TestDataPicker.tsx) draws what TestIdsPicker gives it.
    const ids = source('components/TestIdsPicker.tsx');
    expect(ids).toContain("title: t('testIds.title'), body: t('testIds.body')");
    expect(ids).toContain('testIds.map((row) =>');
    expect(ids).toContain('spoken: `${label}, ${row.number}`');
    const sheet = source('components/TestDataPicker.tsx');
    expect(sheet).toContain('<SheetIntro icon="flask" title={title} description={body} />');
    expect(sheet).toContain('rows.map((row, i)');
    expect(sheet).toContain("fontVariant: ['tabular-nums']");
    expect(sheet).toContain('accessibilityLabel={row.spoken}');
  });

  it('labels each row through the SDK text for its outcome, else the server label', () => {
    expect(testIdLabel(ROWS[1]!, defaultText)).toBe('Not found');
    expect(testIdLabel({ ...ROWS[0]!, outcome: 'document_expired', label: 'Document expired' }, defaultText)).toBe('Document expired');
    expect(defaultText('testIds.title')).toBe('Test IDs');
    expect(defaultText('testIds.body')).toBe('Pick the outcome to simulate');
    for (const key of Object.values(TEST_ID_OUTCOME_KEYS)) expect(TEST_IDS_FIXED_TEXTS[key]).toBeTruthy();
  });

  it('keeps only well-formed rows from the server', () => {
    expect(sandboxTestIdsFrom({ testIds: [...ROWS, { number: 1 }, { ...ROWS[0], tone: 'pink' }] })).toEqual(ROWS);
    expect(sandboxTestIdsFrom(undefined)).toEqual([]);
  });

  it('when a row is picked fills the field, closes the sheet, then returns focus', () => {
    const calls: string[] = [];
    pickTestId(ROWS[2]!, {
      fill: (value) => calls.push(`fill ${value}`),
      close: () => calls.push('close'),
      refocus: () => calls.push('refocus'),
    });
    expect(calls).toEqual(['fill 00000000004', 'close', 'refocus']);
  });
});

describe('the server list', () => {
  it('asks for the ID type and country', async () => {
    const realFetch = globalThis.fetch;
    const fetchMock = jest.fn(async () => new Response(JSON.stringify({ testIds: ROWS }), { status: 200 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    try {
      const api = createVerificationApi('https://api.test', 'pk_test_x');
      expect(await api.sandboxTestIds('NG', 'nin')).toEqual(ROWS);
      const [url] = fetchMock.mock.calls[0] as unknown as [string];
      expect(url).toBe('https://api.test/api/v1/sandbox/test-ids?country=NG&idType=nin');
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

describe('the selected test ID', () => {
  const row: SandboxTestId = { number: '00000000002', outcome: 'not_found', label: 'Not found', tone: 'warning' };
  it('is the ID in the field, whatever its spacing or case', () => {
    expect(testIdSelected(row, '00000000002')).toBe(true);
    expect(testIdSelected(row, '000 000 000 02')).toBe(true);
    expect(testIdSelected({ ...row, number: 'A00000007' }, 'a0000-0007')).toBe(true);
    expect(testIdSelected(row, '00000000001')).toBe(false);
    expect(testIdSelected(row, '')).toBe(false);
    expect(testIdSelected(row, null)).toBe(false);
  });

  it('shows on the sheet as a checked radio with a tick', () => {
    const source = readFileSync(join(__dirname, '../components/TestDataPicker.tsx'), 'utf8');
    expect(source).toContain('accessibilityRole="radiogroup"');
    expect(source).toContain('accessibilityRole="radio"');
    expect(source).toContain('selected={selected}');
  });
});

describe('the control with a test ID in the field', () => {
  const rows: SandboxTestId[] = [
    { number: '00000000001', outcome: 'verified', label: 'Verified', tone: 'success' },
    { number: '00000000002', outcome: 'not_found', label: 'Not found', tone: 'warning' },
  ];
  it('finds the row the field holds, else none', () => {
    expect(selectedTestId(rows, '000 000 000 02')?.outcome).toBe('not_found');
    expect(selectedTestId(rows, '12345')).toBeNull();
    expect(selectedTestId(rows, '')).toBeNull();
  });
  it('keeps the flask and Test data, then the outcome\'s icon in its tint', () => {
    expect(readFileSync(join(__dirname, '../components/TestIdsPicker.tsx'), 'utf8')).toContain('const current = selectedTestId(testIds, value);');
    const source = readFileSync(join(__dirname, '../components/TestDataPicker.tsx'), 'utf8');
    expect(source).toContain('<Icon name="flask" size={14} color={ink} />');
    expect(source).toContain('name={TONES[current.tone].icon} size={14} color={toneTint}');
  });
});
