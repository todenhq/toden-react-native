import type { ReactElement } from 'react';

import type { EngineView } from '../lib/contact-engine-view';

// ─── The engine panel's controls, rendered (round 3: M5R2-05, -06, -08) ──────
//
// jest here has no renderer, but these components hold no React state, so
// each is called as the function it is, with `react-native` and the theme
// mocked, and the element tree it returns is read. That pins behaviour, not
// source text: the waiting names, the other-channel link waiting (and looking
// like it) in engine mode only (mutant R6), and the resend control's shape,
// which decides where focus goes when it leaves the screen.

const mockT = { rename: null as string | null };
const mockFont = { scale: 1 };
jest.mock('react-native', () => ({ Pressable: 'Pressable', View: 'View', Platform: { OS: 'ios' }, useWindowDimensions: () => ({ fontScale: mockFont.scale }) })
);
jest.mock('../components/runtime', () => ({
  useTheme: () => ({ colors: { primary: '#P', textMuted: '#M', textDark: '#D', error: '#E', success: '#S' } }),
}));
jest.mock('../i18n/useText', () => ({
  useText: () => (key: string, vars?: Record<string, string>) =>
    key === 'contact.code.resend' && mockT.rename
      ? mockT.rename
      : (jest.requireActual('../i18n/translate') as typeof import('../i18n/translate')).defaultText(key, vars),
}));
jest.mock('../components/Typography', () => ({ UiText: 'UiText' }));
jest.mock('../components/UiAlert', () => ({ UiAlert: 'UiAlert' }));
jest.mock('../components/ContactCodeEntry', () => ({ ContactCodeEntry: 'ContactCodeEntry' }));
jest.mock('../components/Icon', () => ({ Icon: 'Icon' }));
jest.mock('../components/WhatsAppIcon', () => ({ WhatsAppIcon: 'WhatsAppIcon' }));
jest.mock('../components/ExpiryCountdown', () => ({ ExpiryCountdown: 'ExpiryCountdown' }));
jest.mock('../screens/ContactDeliveryStatus', () => ({ ContactDeliveryStatus: 'ContactDeliveryStatus' }));
jest.mock('../screens/ContactEngineAlert', () => ({ ContactEngineAlert: 'ContactEngineAlert' }));
jest.mock('../screens/contactAnnounce', () => ({ useFilledAfterSettle: () => true }));
jest.mock('../components/UiButton', () => ({ UiButton: 'UiButton' }));
jest.mock('../components/StaggerIn', () => ({ StaggerIn: 'StaggerIn' }));
jest.mock('../screens/BackgroundAskParts', () => ({ AskHero: 'AskHero', AskReasons: 'AskReasons' }));

/* eslint-disable @typescript-eslint/no-require-imports */
const { ContactResendControl } = require('../screens/ContactResendControl') as typeof import('../screens/ContactResendControl');
const { ContactCodeActions, ContactCodeStep } = require('../screens/ContactCodeStep') as typeof import('../screens/ContactCodeStep');
const { ContactResendButton } = require('../screens/ContactResendControl') as typeof import('../screens/ContactResendControl');
const { resendControlShape, resendFocusTarget } = require('../lib/contact-resend-focus') as typeof import('../lib/contact-resend-focus');
/* eslint-enable @typescript-eslint/no-require-imports */

type El = ReactElement<Record<string, unknown>>;
const kids = (el: unknown): unknown[] => {
  if (Array.isArray(el)) return el.flatMap(kids);
  if (!el || typeof el !== 'object' || !('props' in el)) return [];
  const node = el as El;
  return [node, ...kids(node.props.children)];
};
/** All the text under an element, nested runs (the bold countdown time) included. */
const flatText = (node: unknown): string => {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flatText).join('');
  if (node && typeof node === 'object' && 'props' in node) return flatText((node as El).props.children);
  return '';
};
const textOf = (el: unknown): string => flatText(el);

const view = (over: Partial<EngineView>): EngineView => ({
  mode: 'engine', challengeId: 'chal_1', channel: 'sms', smsFallback: false, textInsteadOpen: true, delivery: 'accepted', statusKey: null,
  resend: 'ready', resendSeconds: null, resendNoteKey: null, resendTap: 'resend', errorKey: null, errorWaitSeconds: null, expired: false,
  primary: 'verify', codeField: 'enabled', expiresAt: null, codeLength: 6, ...over,
});

beforeEach(() => {
  mockT.rename = null;
  mockFont.scale = 1;
});

describe('the resend control', () => {
  const render = (v: EngineView, busy = false) => ContactResendControl({ view: v, busy, onResend: () => undefined }) as El | null;

  it('is named with its visible label while it waits, never the ticking time (M5R2-08)', () => {
    const waiting = render(view({ resend: 'countdown', resendSeconds: 25 }))!;
    expect(waiting.props.accessibilityLabel).toBe('Resend code, not available yet');
    expect(textOf(waiting)).toBe('Resend code in 0:25');
    expect(render(view({ resend: 'busy' }))!.props.accessibilityLabel).toBe('Resend code, not available yet');
    expect(render(view({}))!.props.accessibilityLabel).toBe('Resend code');
  });

  it('follows a renamed label, in the visible countdown and the name alike (round 4, A11Y-02)', () => {
    mockT.rename = 'Send again';
    const waiting = render(view({ resend: 'countdown', resendSeconds: 25 }))!;
    expect(textOf(waiting)).toBe('Send again in 0:25');
    expect(waiting.props.accessibilityLabel).toBe('Send again, not available yet');
    expect(textOf(render(view({ resend: 'retryWait', resendSeconds: 4 }))!)).toBe('Send again in 0:04');
    expect(textOf(render(view({ resend: 'busy' }))!)).toBe('Send again');
    expect(render(view({}))!.props.accessibilityLabel).toBe('Send again');
  });

  it('keeps one name across ticks, and the name holds the visible label', () => {
    const at25 = render(view({ resend: 'countdown', resendSeconds: 25 }))!;
    const at24 = render(view({ resend: 'countdown', resendSeconds: 24 }))!;
    expect(at24.props.accessibilityLabel).toBe(at25.props.accessibilityLabel);
    expect(textOf(at24)).toBe('Resend code in 0:24');
    expect(textOf(at24).startsWith(String(at24.props.accessibilityLabel).split(',')[0]!)).toBe(true);
  });

  it('renders what its shape says', () => {
    expect(render(view({ primary: 'resendNew' }))).toBeNull();
    expect(resendControlShape(view({ primary: 'resendNew' }), false)).toBe('none');
    expect(render(view({ resend: 'hidden', resendNoteKey: 'contact.delivery.resendLimit' }))!.props.text).toBe(
      'No more codes can be sent. Enter the last code you received.',
    ); // ContactResendNote: contactResendNote.test.ts
    expect(resendControlShape(view({ resend: 'hidden', resendNoteKey: 'contact.delivery.resendLimit' }), false)).toBe('note');
    expect(resendControlShape(view({ primary: 'resendNew' }), true)).toBe('button'); // busy still renders
  });
});

describe('focus when the resend control leaves (M5R2-05)', () => {
  it('goes to the field when it takes a code, else the primary; only when a button went away', () => {
    expect(resendFocusTarget('button', 'none', 'enabled')).toBe('code');
    expect(resendFocusTarget('button', 'note', 'disabled')).toBe('primary');
    expect(resendFocusTarget('button', 'button', 'enabled')).toBeNull();
    expect(resendFocusTarget('note', 'none', 'enabled')).toBeNull();
    expect(resendFocusTarget('none', 'button', 'enabled')).toBeNull();
  });
});

/** Every string in a tree, in order, the strings inside children arrays included. */
const allText = (el: unknown): string => {
  if (typeof el === 'string') return el;
  if (Array.isArray(el)) return el.map(allText).join('');
  if (!el || typeof el !== 'object' || !('props' in el)) return '';
  return allText((el as El).props.children);
};
const buttons = (el: unknown) => kids(el).filter((k) => (k as El).type === 'UiButton') as El[];

describe('the actions under the primary (M5R2-06, mutant R6)', () => {
  const render = (engine: { view: EngineView; busy: boolean } | undefined, busy = false, otherChannel: 'sms' | 'whatsapp' | null = 'whatsapp') =>
    ContactCodeActions({ busy, otherChannel, onResend: () => undefined, engine: engine && { ...engine, onResend: () => undefined } });
  const other = (el: unknown) => buttons(el).find((b) => /SMS|^Send code on WhatsApp$/.test(String(b.props.label)))!;

  it('reads exactly "Send code on WhatsApp" for WhatsApp, the opt-in Core records (QA H3), and "Get it by SMS" for SMS', () => {
    expect(other(render(undefined)).props).toMatchObject({ label: 'Send code on WhatsApp', variant: 'outline' });
    expect(other(render(undefined, false, 'sms')).props.label).toBe('Get it by SMS');
  });

  it.each(['countdown', 'retryWait', 'busy'] as const)('waits, disabled, while resend is %s', (resend) => {
    expect(other(render({ view: view({ resend, resendSeconds: 5 }), busy: false })).props.disabled).toBe(true);
  });

  it('is open when resend is ready or hidden, and in legacy waits only while busy', () => {
    for (const resend of ['ready', 'hidden'] as const) expect(other(render({ view: view({ resend }), busy: false })).props.disabled).toBe(false);
    expect(other(render(undefined, true)).props.disabled).toBe(true);
    expect(other(render(undefined, false)).props.disabled).toBe(false);
  });

  it('sits beside Resend at equal width, and stacks under large text', () => {
    const row = kids(render(undefined)).find((k) => (k as El).type === 'View') as El;
    expect((row.props.style as Record<string, unknown>).flexDirection).toBe('row');
    expect(buttons(render(undefined)).map((b) => b.props.label)).toEqual(['Resend code', 'Send code on WhatsApp']);
    mockFont.scale = 1.5;
    const stacked = kids(render(undefined)).find((k) => (k as El).type === 'View') as El;
    expect((stacked.props.style as Record<string, unknown>).flexDirection).toBe('column');
  });

  it('does not repeat Resend for a used-up code, whose primary sends the new one', () => {
    const used = ContactCodeActions({ busy: false, usedUp: true, otherChannel: null, onResend: () => undefined });
    expect(used).toBeNull();
  });
});

describe('the Resend button', () => {
  const render = (v: EngineView, busy = false) => ContactResendButton({ view: v, busy, onResend: () => undefined }) as El | null;

  it('counts down disabled with a name that does not tick, then reads "Resend code"', () => {
    const waiting = render(view({ resend: 'countdown', resendSeconds: 16 }))!;
    expect(waiting.props).toMatchObject({ variant: 'outline', label: 'Resend code in 0:16', disabled: true, accessibilityLabel: 'Resend code, not available yet' });
    expect(render(view({ resend: 'ready' }))!.props).toMatchObject({ label: 'Resend code', disabled: false, accessibilityLabel: 'Resend code' });
    expect(render(view({ resend: 'ready', primary: 'resendNew' }))).toBeNull();
  });
});

describe('the code screen', () => {
  const render = (over: Partial<Parameters<typeof ContactCodeStep>[0]> = {}) =>
    ContactCodeStep({
      fieldKey: 'k', codeLength: 6, inputStyle: 'segmented', code: '', busy: false, error: null, expiresAt: null,
      onChange: () => undefined, onCheck: () => undefined,
      channel: 'phone', shownVia: 'whatsapp', destination: '+2348031234567', onChangeDestination: () => undefined, ...over,
    });

  it('opens as the chip intro does: the hero, "Enter the 6-digit code" and where to look', () => {
    const tree = kids(render());
    expect(tree.some((k) => (k as El).type === 'AskHero')).toBe(true);
    const title = tree.find((k) => (k as El).props.accessibilityRole === 'header') as El;
    expect([title.props.variant, title.props.children]).toEqual(['heading2', 'Enter the 6-digit code']);
    expect(allText(render())).toContain('Open WhatsApp to find your code.');
    expect(allText(render({ alphanumeric: true, codeLength: 8 }))).toContain('Enter the 8-character code');
    expect(allText(render({ channel: 'email', shownVia: null }))).toContain('Check your inbox and spam folder.');
  });

  it("puts the organisation's reworded instruction under the title when the workflow has one", () => {
    expect(allText(render({ codeSentCustomised: true }))).toContain('Enter the 6-digit code we sent to +2348031234567 by WhatsApp.');
  });

  it('moves where the code went into the card, with Change named for the step, and the privacy row', () => {
    const card = kids(render({ company: 'Acme Bank' })).find((k) => (k as El).type === 'AskReasons') as El;
    const [sent, privacy] = card.props.reasons as Array<Record<string, unknown>>;
    expect([sent!.title, sent!.caption]).toEqual(['+234 803 123 4567', 'Sent on WhatsApp']);
    expect((sent!.trailing as El).props).toMatchObject({ variant: 'ghost', label: 'Change', accessibilityLabel: 'Change phone number' });
    expect([privacy!.title, privacy!.caption]).toEqual(['Keep this code private', 'No one from Toden or Acme Bank will ask for it.']);
    const email = kids(render({ channel: 'email', shownVia: null, destination: 'a@b.co' })).find((k) => (k as El).type === 'AskReasons') as El;
    const [mail, quiet] = email.props.reasons as Array<Record<string, unknown>>;
    expect([mail!.title, mail!.caption, (mail!.trailing as El).props.accessibilityLabel]).toEqual(['a@b.co', 'Sent by email', 'Change email address']);
    expect(quiet!.caption).toBe('Don\u2019t share it with anyone.');
  });

  it('draws no Paste code and no "We sent it" sentence at the top', () => {
    const text = allText(render());
    expect(text).not.toContain('Paste code');
    expect(text).not.toContain('We sent it');
  });

  it('adds the test-mode callout in Sandbox and Development only, naming Core\u2019s all-zero code', () => {
    const callout = (environment: string | null) => {
      const el = kids(render({ environment })).find((k) => typeof (k as El).type === 'function' && ((k as El).type as { name?: string }).name === 'TestModeCallout') as El | undefined;
      return el && ((el.type as (p: unknown) => El)(el.props));
    };
    const shown = callout('SANDBOX')!;
    expect(shown.props).toMatchObject({ testID: 'contact-test-mode', accessibilityLabel: 'Test mode. Use 000000. No real code was sent.' });
    expect(kids(shown).some((k) => (k as El).type === 'Icon' && (k as El).props.name === 'flask')).toBe(true);
    expect(callout('PRODUCTION')).toBeUndefined();
  });

  it('puts the alert in the engine region in engine mode, and in 4.5.0\'s card in legacy (A1)', () => {
    const withError = (engine: { view: EngineView } | undefined) => kids(render({ error: 'Back soon.', engine: engine && { ...engine, codeEpoch: 1 } }));
    expect(withError({ view: view({}) }).find((k) => (k as El).type === 'ContactEngineAlert')).toMatchObject({ props: { title: 'Back soon.' } });
    expect(withError(undefined).find((k) => (k as El).type === 'ContactEngineAlert')).toBeUndefined();
    expect(withError(undefined).find((k) => (k as El).type === 'UiAlert')).toMatchObject({ props: { title: 'Back soon.' } });
  });

  it('hands the code epoch to the status line, for its announcement key (M5R2-03)', () => {
    const status = kids(render({ engine: { view: view({}), codeEpoch: 1 } })).find((k) => (k as El).type === 'ContactDeliveryStatus') as El;
    expect(status.props.codeEpoch).toBe(1);
  });
});
