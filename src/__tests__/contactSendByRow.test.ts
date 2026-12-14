import type { ReactElement } from 'react';

import type { HookRunner } from './helpers/hookRunner';
import { SEND_CODE_ON_WHATSAPP } from '../config/whatsapp-optin';

// ─── "Send the code by" and the Send button, rendered ───────────────────────
//
// jest here has no renderer, so each component is called as the function it
// is under the minimal hook runner, with `react-native` and the leaf parts
// mocked, and the element tree it returns is read. The row (user decision
// 2026-12-13) shows only for two or more channels, is one button named
// "Send the code by WhatsApp, change", and opens the Change sheet, which lists
// only the channels it is given as a radio group, the chosen one ticked; a
// pick sets the channel and closes the sheet. The Send button reads Core's
// "Send code on WhatsApp" with WhatsApp chosen and the ordinary "Send code"
// with SMS, and sends the chosen channel.

const mockHaptics = { taps: 0 };
jest.mock('react-native', () => ({
  View: 'View', Pressable: 'Pressable', Platform: { OS: 'android' },
  AccessibilityInfo: { setAccessibilityFocus: () => undefined }, findNodeHandle: () => null,
})
);
jest.mock('react', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHookRunner } = jest.requireActual('./helpers/hookRunner') as typeof import('./helpers/hookRunner');
  const runner = createHookRunner();
  return { ...(jest.requireActual('react') as object), __runner: runner, useRef: runner.useRef, useState: runner.useState, useEffect: runner.useEffect };
});
jest.mock('../components/runtime', () => ({
  useTheme: () => ({ colors: { primary: '#5645F5', border: '#D3CFFC', textMuted: '#777', textDark: '#070330' } }),
}));
jest.mock('../components/Typography', () => ({ UiText: 'UiText' }));
jest.mock('../components/Icon', () => ({ Icon: 'Icon' }));
jest.mock('../components/WhatsAppIcon', () => ({ WhatsAppIcon: 'WhatsAppIcon' }));
jest.mock('../components/glass/FloatingSheet', () => ({ FloatingSheet: 'FloatingSheet' }));
jest.mock('../components/SheetParts', () => ({ SheetBody: 'SheetBody', SheetCard: 'SheetCard', SheetIntro: 'SheetIntro', SheetRow: 'SheetRow' }));
jest.mock('../components/UiButton', () => ({ UiButton: 'UiButton' }));
jest.mock('../screens/BackgroundAskParts', () => ({ AskReasons: 'AskReasons' }));
jest.mock('../components/StaggerIn', () => ({ StaggerIn: 'StaggerIn' }));
jest.mock('../screens/ContactFooterNote', () => ({ ContactFooterNote: 'ContactFooterNote' }));
jest.mock('../services/haptics', () => ({ tapHaptic: () => (mockHaptics.taps += 1) }));
jest.mock('../i18n/useText', () => ({
  useText: () => (jest.requireActual('../i18n/translate') as typeof import('../i18n/translate')).defaultText,
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const runner = (require('react') as { __runner: HookRunner }).__runner;
const { ContactSendByRow, SendBySheetBody } = require('../screens/ContactSendByRow') as typeof import('../screens/ContactSendByRow');
const { ContactActions } = require('../screens/ContactActions') as typeof import('../screens/ContactActions');
/* eslint-enable @typescript-eslint/no-require-imports */

type El = ReactElement<Record<string, unknown>>;
const kids = (el: unknown): El[] => {
  if (Array.isArray(el)) return el.flatMap(kids);
  if (!el || typeof el !== 'object' || !('props' in el)) return [];
  return [el as El, ...kids((el as El).props.children)];
};
const textOf = (el: unknown): string[] =>
  kids(el).filter((k) => k.type === 'UiText').map((k) => String(k.props.children));

beforeEach(() => {
  runner.reset();
  mockHaptics.taps = 0;
});

describe('the "Send the code by" row', () => {
  const picked: string[] = [];
  const render = (over: Partial<Parameters<typeof ContactSendByRow>[0]> = {}) =>
    runner.render(() => ContactSendByRow({ offered: ['whatsapp', 'sms'], via: 'whatsapp', onPick: (c) => picked.push(c), ...over }));
  beforeEach(() => picked.splice(0));

  it('is nothing with one channel', () => {
    expect(render({ offered: ['sms'], via: 'sms' })).toBeNull();
    expect(render({ offered: ['whatsapp'] })).toBeNull();
  });

  /** The card's one row, and its Change. */
  const row = (tree: unknown) => (kids(tree).find((k) => k.type === 'AskReasons')!.props.reasons as Array<Record<string, unknown>>)[0]!;
  const change = (tree: unknown) => row(tree).trailing as El;

  it('is one grouped-card row: "Send the code by" over the channel and its line, the WhatsApp glyph, and Change named for it', () => {
    const r = row(render());
    expect([r.stage, r.title, r.caption]).toEqual(['Send the code by', 'WhatsApp', 'Needs WhatsApp']);
    expect((r.glyph as El).type).toBe('WhatsAppIcon');
    expect(change(render()).props).toMatchObject({ variant: 'ghost', label: 'Change', accessibilityLabel: 'Send the code by WhatsApp, change' });
    const sms = row(render({ via: 'sms' }));
    expect([sms.title, sms.caption, sms.glyph]).toEqual(['SMS', 'Text message', undefined]);
    expect(change(render({ via: 'sms' })).props.accessibilityLabel).toBe('Send the code by SMS, change');
  });

  it('opens the sheet on a press of Change, and not while disabled', () => {
    const sheet = () => kids(render()).find((k) => k.type === 'FloatingSheet')!;
    expect(sheet().props.visible).toBe(false);
    (change(render()).props.onPress as () => void)();
    expect(sheet().props.visible).toBe(true);
    runner.reset();
    expect(change(render({ disabled: true })).props.disabled).toBe(true);
  });

  it('a pick sets the channel, closes the sheet and is felt; the same channel changes nothing', () => {
    (change(render()).props.onPress as () => void)();
    const body = kids(render()).find((k) => k.type === SendBySheetBody)!;
    (body.props.onChoose as (c: string) => void)('sms');
    expect(picked).toEqual(['sms']);
    expect(kids(render()).find((k) => k.type === 'FloatingSheet')!.props.visible).toBe(false);
    expect(mockHaptics.taps).toBe(1);
    (body.props.onChoose as (c: string) => void)('whatsapp');
    expect(picked).toEqual(['sms']);
  });
});

describe('the Change sheet', () => {
  const render = (offered: Array<'sms' | 'whatsapp'>, via: 'sms' | 'whatsapp', onChoose = (_: string) => undefined) =>
    runner.render(() => SendBySheetBody({ offered, via, onChoose }));

  it('titles itself and lists only the channels given, as a radio group with the chosen one ticked', () => {
    const tree = render(['whatsapp', 'sms'], 'whatsapp');
    expect(kids(tree).find((k) => k.type === 'SheetIntro')!.props).toMatchObject({ title: 'Send the code by', description: 'Choose how you get your code' });
    expect(kids(tree).find((k) => k.type === 'SheetCard')!.props).toMatchObject({ accessibilityRole: 'radiogroup', accessibilityLabel: 'Send the code by' });
    const rows = kids(tree).filter((k) => k.type === 'SheetRow');
    expect(rows.map((r) => [r.props.title, r.props.caption, r.props.selected, r.props.accessibilityRole])).toEqual([
      ['WhatsApp', 'Needs WhatsApp', true, 'radio'],
      ['SMS', 'Text message', false, 'radio'],
    ]);
    expect(rows.map((r) => (r.props.trailing as El | null)?.props.name ?? null)).toEqual(['check', null]);
    expect(kids(render(['sms'], 'sms')).filter((k) => k.type === 'SheetRow')).toHaveLength(1);
  });

  it('chooses the channel of the row pressed', () => {
    const chosen: string[] = [];
    const rows = kids(render(['whatsapp', 'sms'], 'whatsapp', (c) => void chosen.push(c))).filter((k) => k.type === 'SheetRow');
    (rows[1]!.props.onPress as () => void)();
    expect(chosen).toEqual(['sms']);
  });
});

describe('the Send button while WhatsApp is on offer', () => {
  const sent: string[] = [];
  const render = (via: 'sms' | 'whatsapp', hasChallenge = false) =>
    runner.render(() => ContactActions({
      hasChallenge, busy: false, disabled: false, required: true, isEmail: false,
      onPrimary: () => sent.push('primary'), onSkip: () => undefined,
      choice: { via, onSend: () => sent.push(via) },
    }));
  const button = (el: unknown) => kids(el).find((k) => k.type === 'UiButton')!;
  beforeEach(() => sent.splice(0));

  it('reads Core\'s words with WhatsApp and the ordinary "Send code" with SMS, and sends the chosen channel', () => {
    expect(SEND_CODE_ON_WHATSAPP).toBe('Send code on WhatsApp');
    const wa = button(render('whatsapp'));
    expect(wa.props).toMatchObject({ label: SEND_CODE_ON_WHATSAPP, accessibilityLabel: SEND_CODE_ON_WHATSAPP });
    (wa.props.onPress as () => void)();
    const sms = button(render('sms'));
    expect(sms.props.label).toBe('Send code');
    (sms.props.onPress as () => void)();
    expect(sent).toEqual(['whatsapp', 'sms']);
  });

  it('verifies once a code is out', () => {
    const verify = button(render('whatsapp', true));
    expect(verify.props.label).toBe('Verify code');
    (verify.props.onPress as () => void)();
    expect(sent).toEqual(['primary']);
  });
});
