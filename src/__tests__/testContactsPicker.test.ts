import type { ReactElement } from 'react';

import type { HookRunner } from './helpers/hookRunner';
import type { TestContact } from '../lib/testContacts';
import type { SandboxTestId } from '../lib/testIds';

// ─── The Test data control and its sheet, rendered ───────────────────────────
//
// jest here has no renderer, so each component is called as the function it
// is, its hooks kept by the hook runner, with `react-native` and the house
// parts mocked, and the element tree it returns is read: the phone and email
// sheets (2026-12-13), and the ID sheet after it moved onto the shared one.

jest.mock('react', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHookRunner } = jest.requireActual('./helpers/hookRunner') as typeof import('./helpers/hookRunner');
  const runner = createHookRunner();
  return {
    ...(jest.requireActual('react') as object),
    __runner: runner,
    useState: runner.useState,
    useRef: runner.useRef,
    useEffect: runner.useEffect,
  };
});
jest.mock(
  'react-native',
  () => ({
    View: 'View',
    Pressable: 'Pressable',
    Platform: { OS: 'android', select: (o: { default: unknown }) => o.default },
    useWindowDimensions: () => ({ width: 400, height: 800 }),
  })
);
jest.mock('../components/glass/FloatingSheet', () => ({ FloatingSheet: 'FloatingSheet' }));
jest.mock('../components/glass/sheetChrome', () => ({ SheetScrollView: 'SheetScrollView' }));
jest.mock('../components/Icon', () => ({ Icon: 'Icon' }));
jest.mock('../components/Typography', () => ({ UiText: 'UiText' }));
jest.mock('../components/SheetParts', () => ({ SheetBody: 'SheetBody', SheetCard: 'SheetCard', SheetIntro: 'SheetIntro', SheetRow: 'SheetRow' }));
jest.mock('../components/TestResultSheet', () => ({ useTestResultTint: (tint?: string) => `tint:${tint ?? 'none'}` }));
const mockFlow = { environment: 'SANDBOX' as string | undefined, api: {} as object | null };
jest.mock('../components/runtime', () => ({
  useTheme: () => ({ colors: { primary: '#0F766E', textDark: '#111111', textSecondary: '#555555' } }),
  useFlowState: (select: (s: unknown) => unknown) => select({ serverConfig: { environment: mockFlow.environment }, api: mockFlow.api }),
}));
jest.mock('../i18n/useText', () => ({
  useText: () => (jest.requireActual('../i18n/translate') as typeof import('../i18n/translate')).defaultText,
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const runner = (require('react') as { __runner: HookRunner }).__runner;
const { TestDataControl, TestDataSheetBody } = require('../components/TestDataPicker') as typeof import('../components/TestDataPicker');
const { TestContactsControl, TestContactsSheetBody } = require('../components/TestContactsPicker') as typeof import('../components/TestContactsPicker');
const { TestIdsSheetBody } = require('../components/TestIdsPicker') as typeof import('../components/TestIdsPicker');
const { useTestContacts } = require('../components/useTestContacts') as typeof import('../components/useTestContacts');
/* eslint-enable @typescript-eslint/no-require-imports */

type El = ReactElement<Record<string, unknown>>;
const kids = (el: unknown): El[] => {
  if (Array.isArray(el)) return el.flatMap(kids);
  if (!el || typeof el !== 'object' || !('props' in el)) return [];
  const node = el as El;
  return [node, ...kids(node.props.children), ...kids(node.props.trailing)];
};
const ofType = (el: unknown, type: unknown) => kids(el).filter((k) => k.type === type);
const texts = (el: unknown) => ofType(el, 'UiText').map((k) => k.props.children);

const PHONE: TestContact[] = [
  { value: '+2348021234100', channel: 'phone', country: 'NG', outcome: 'verified', label: 'Verifies first time', tone: 'success' },
  { value: '+2348021234102', channel: 'phone', country: 'NG', outcome: 'sms_fallback_refused', label: 'WhatsApp and text message fail', tone: 'danger' },
];
const EMAIL: TestContact[] = [
  { value: 'verified@example.com', channel: 'email', country: null, outcome: 'verified', label: 'Verifies first time', tone: 'success' },
  { value: 'bounce@example.com', channel: 'email', country: null, outcome: 'undeliverable', label: 'Bounces', tone: 'danger' },
];

/** The shared sheet a picker's body hands its content to, drawn. */
function drawSheet(body: El): El {
  expect(body.type).toBe(TestDataSheetBody);
  return TestDataSheetBody(body.props as unknown as Parameters<typeof TestDataSheetBody>[0]) as El;
}

beforeEach(() => runner.reset());

describe('the Test numbers sheet', () => {
  const picked: TestContact[] = [];
  const sheet = (value?: string) =>
    drawSheet(TestContactsSheetBody({ channel: 'phone', testContacts: PHONE, value, onPick: (row) => picked.push(row) }) as El);

  it('opens with the flask, "Test numbers" and its line, then a radio group named by the title', () => {
    const tree = sheet();
    expect(ofType(tree, 'SheetIntro')[0]!.props).toMatchObject({ icon: 'flask', title: 'Test numbers', description: 'Pick the outcome to simulate' });
    expect(ofType(tree, 'SheetCard')[0]!.props).toMatchObject({ accessibilityRole: 'radiogroup', accessibilityLabel: 'Test numbers' });
  });

  it('shows each outcome with the formatted number at the end in tabular monospace', () => {
    const rows = ofType(sheet(), 'SheetRow');
    expect(rows.map((r) => r.props.title)).toEqual(['Verifies first time', 'WhatsApp and text message fail']);
    expect(rows.map((r) => r.props.accessibilityLabel)).toEqual([
      'Verifies first time, +234 802 123 4100',
      'WhatsApp and text message fail, +234 802 123 4102',
    ]);
    expect(rows.every((r) => r.props.accessibilityRole === 'radio' && r.props.caption === null)).toBe(true);
    const number = ofType(rows[0]!.props.trailing, 'UiText')[0]!;
    expect(number.props.children).toBe('+234 802 123 4100');
    expect(number.props.style).toMatchObject({ fontVariant: ['tabular-nums'] });
  });

  it('selects the row the field holds and picks the row pressed', () => {
    const rows = ofType(sheet('+2348021234102'), 'SheetRow');
    expect(rows.map((r) => r.props.selected)).toEqual([false, true]);
    picked.splice(0);
    (rows[0]!.props.onPress as () => void)();
    expect(picked).toEqual([PHONE[0]]);
  });
});

describe('the Test emails sheet', () => {
  it('shows the address under the label, not at the end', () => {
    const tree = drawSheet(TestContactsSheetBody({ channel: 'email', testContacts: EMAIL, value: 'Bounce@example.com', onPick: () => undefined }) as El);
    expect(ofType(tree, 'SheetIntro')[0]!.props.title).toBe('Test emails');
    const rows = ofType(tree, 'SheetRow');
    expect(rows.map((r) => [r.props.title, r.props.caption, r.props.selected])).toEqual([
      ['Verifies first time', 'verified@example.com', false],
      ['Bounces', 'bounce@example.com', true],
    ]);
    expect(texts(rows[1]!.props.trailing)).toEqual([]);
    expect(rows[1]!.props.accessibilityLabel).toBe('Bounces, bounce@example.com');
  });
});

describe('the Test data control', () => {
  it('is named "Test data", with the outcome the field holds after it', () => {
    const control = TestContactsControl({ channel: 'email', testContacts: EMAIL, value: 'bounce@example.com', onFill: () => undefined, focusField: () => undefined }) as El;
    expect(control.type).toBe(TestDataControl);
    expect(control.props).toMatchObject({ controlLabel: 'Test data', current: { label: 'Bounces', tone: 'danger' }, testID: 'test-contacts-control' });
    const empty = TestContactsControl({ channel: 'email', testContacts: EMAIL, value: 'me@example.com', onFill: () => undefined, focusField: () => undefined }) as El;
    expect(empty.props.current).toBeNull();
  });

  it('opens the sheet, and a pick fills the field, closes it and then focuses the field', () => {
    jest.useFakeTimers();
    try {
      const calls: string[] = [];
      const props = TestContactsControl({
        channel: 'phone',
        testContacts: PHONE,
        value: '+2348021234100',
        onFill: (row) => calls.push(`fill ${row.value} ${row.country}`),
        focusField: () => calls.push('focus'),
      }).props as unknown as Parameters<typeof TestDataControl>[0];
      const draw = () => runner.render(() => TestDataControl(props)) as El;

      let tree = draw();
      const button = ofType(tree, 'Pressable')[0]!;
      expect(button.props).toMatchObject({ accessibilityRole: 'button', accessibilityLabel: 'Test data, Verifies first time' });
      expect(button.props.hitSlop).toEqual({ top: 14, bottom: 14, left: 6, right: 6 });
      expect(ofType(tree, 'FloatingSheet')[0]!.props.visible).toBe(false);

      (button.props.onPress as () => void)();
      tree = draw();
      expect(ofType(tree, 'FloatingSheet')[0]!.props.visible).toBe(true);

      const body = ofType(tree, TestDataSheetBody)[0]!;
      const rows = ofType(drawSheet(body), 'SheetRow');
      (rows[1]!.props.onPress as () => void)();
      expect(calls).toEqual(['fill +2348021234102 NG']);
      tree = draw();
      expect(ofType(tree, 'FloatingSheet')[0]!.props.visible).toBe(false);
      // Android reports no dismissal: focus follows once the sheet has slid away.
      jest.advanceTimersByTime(320);
      expect(calls).toEqual(['fill +2348021234102 NG', 'focus']);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('the Test IDs sheet on the shared sheet', () => {
  const ids: SandboxTestId[] = [
    { number: '00000000001', outcome: 'verified', label: 'Verified', tone: 'success' },
    { number: '00000000002', outcome: 'not_found', label: 'Not found', tone: 'warning' },
  ];
  it('keeps its title, its rows with the number at the end, and the selected one', () => {
    const picked: SandboxTestId[] = [];
    const tree = drawSheet(TestIdsSheetBody({ testIds: ids, value: '000 000 000 02', onPick: (row) => picked.push(row) }) as El);
    expect(ofType(tree, 'SheetIntro')[0]!.props).toMatchObject({ title: 'Test IDs', description: 'Pick the outcome to simulate' });
    const rows = ofType(tree, 'SheetRow');
    expect(rows.map((r) => [r.props.accessibilityLabel, r.props.selected, r.props.caption])).toEqual([
      ['Verified, 00000000001', false, null],
      ['Not found, 00000000002', true, null],
    ]);
    expect(texts(rows[0]!.props.trailing)).toEqual(['00000000001']);
    (rows[0]!.props.onPress as () => void)();
    expect(picked).toEqual([ids[0]]);
  });
});

describe('the server list for the field', () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('asks for the dial-code country, asks again when it changes, and keeps each list', async () => {
    const sandboxTestContacts = jest.fn(async (_channel: string, country?: string | null) => (country === 'NG' ? PHONE : []));
    mockFlow.environment = 'SANDBOX';
    mockFlow.api = { sandboxTestContacts };
    expect(runner.render(() => useTestContacts('phone', null))).toEqual([]);
    expect(sandboxTestContacts).not.toHaveBeenCalled();
    runner.render(() => useTestContacts('phone', 'NG'));
    await settle();
    expect(runner.render(() => useTestContacts('phone', 'NG'))).toEqual(PHONE);
    runner.render(() => useTestContacts('phone', 'KE'));
    await settle();
    expect(runner.render(() => useTestContacts('phone', 'KE'))).toEqual([]);
    runner.render(() => useTestContacts('phone', 'NG'));
    await settle();
    expect(runner.render(() => useTestContacts('phone', 'NG'))).toEqual(PHONE);
    expect(sandboxTestContacts.mock.calls).toEqual([['phone', 'NG'], ['phone', 'KE']]);
  });

  it('offers nothing after a failure, and asks again next time', async () => {
    const sandboxTestContacts = jest.fn(async () => {
      throw new Error('test_contacts_not_available');
    });
    mockFlow.environment = 'DEVELOPMENT';
    mockFlow.api = { sandboxTestContacts };
    runner.render(() => useTestContacts('email', null));
    await settle();
    expect(runner.render(() => useTestContacts('email', null))).toEqual([]);
    runner.reset();
    runner.render(() => useTestContacts('email', null));
    await settle();
    expect(sandboxTestContacts.mock.calls).toEqual([['email', null], ['email', null]]);
  });

  it('never asks in Production', async () => {
    const sandboxTestContacts = jest.fn(async () => EMAIL);
    mockFlow.environment = 'PRODUCTION';
    mockFlow.api = { sandboxTestContacts };
    runner.render(() => useTestContacts('email', null));
    await settle();
    expect(runner.render(() => useTestContacts('email', null))).toEqual([]);
    expect(sandboxTestContacts).not.toHaveBeenCalled();
  });
});
