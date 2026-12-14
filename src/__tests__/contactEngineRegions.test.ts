import type { ReactElement } from 'react';

// ─── The live regions, rendered (review A1, A2; round 3 M5R2-03, -04, -09) ───
//
// jest here has no renderer. These components' only React state is in the
// announce hooks (screens/contactAnnounce.ts, driven on their own in
// contactEngineAnnounce.test.ts), so with those hooks mocked each component
// is called as the function it is and its tree read. That pins what the
// source regexes pinned before, by behaviour: the region type, that it is
// empty until the settle fills it, what each one announces and under which
// key (mutant R5: an alert that no longer announces fails here).

const mockHooks = { filled: true, fills: [] as unknown[], said: [] as Array<[string | null, string | null, string[]]> };
jest.mock('react-native', () => ({ View: 'View', Platform: { OS: 'ios' } })
);
jest.mock('../screens/contactAnnounce', () => ({
  ...(jest.requireActual('../screens/contactAnnounce') as object),
  useFilledAfterSettle: (key?: unknown) => (mockHooks.fills.push(key ?? 0), mockHooks.filled),
  useIosAnnouncement: (key: string | null, text: string | null) => void mockHooks.said.push([key, text, ['ios']]),
  useAnnouncement: (key: string | null, text: string | null, on: string[] = ['ios']) => void mockHooks.said.push([key, text, on]),
}));
jest.mock('../components/runtime', () => ({
  useTheme: () => ({ colors: { textMuted: '#M', textDark: '#D', error: '#E', success: '#S' } }),
  useVerificationConfig: () => ({}),
}));
jest.mock('../i18n/useText', () => ({
  useText: () => (jest.requireActual('../i18n/translate') as typeof import('../i18n/translate')).defaultText,
}));
jest.mock('../components/StaggerIn', () => ({ useReduceMotion: () => false }));
jest.mock('../components/Typography', () => ({ UiText: 'UiText' }));
jest.mock('../components/Icon', () => ({ Icon: 'Icon' }));
jest.mock('../components/Spinner', () => ({ Spinner: 'Spinner' }));
jest.mock('../components/UiAlert', () => ({ UiAlert: 'UiAlert' }));
jest.mock('../components/UiInput', () => ({ UiInput: 'UiInput' }));
jest.mock('../components/PhoneNumberInput', () => ({ PhoneNumberInput: 'PhoneNumberInput' }));
// The tester's Test data (Sandbox and Development only) is off here: the field as a customer sees it.
jest.mock('../screens/useContactTestData', () => ({
  useContactTestData: () => ({ accessory: undefined, emailField: { current: null }, phoneField: { current: null }, onCountryChange: () => undefined }),
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const { ContactDeliveryStatus } = require('../screens/ContactDeliveryStatus') as typeof import('../screens/ContactDeliveryStatus');
const { ContactEngineAlert } = require('../screens/ContactEngineAlert') as typeof import('../screens/ContactEngineAlert');
const { ContactDestinationField } = require('../screens/ContactDestinationField') as typeof import('../screens/ContactDestinationField');
/* eslint-enable @typescript-eslint/no-require-imports */

type El = ReactElement<Record<string, unknown>>;
const kids = (el: unknown): El[] => {
  if (Array.isArray(el)) return el.flatMap(kids);
  if (!el || typeof el !== 'object' || !('props' in el)) return [];
  return [el as El, ...kids((el as El).props.children)];
};
const texts = (el: unknown) => kids(el).flatMap((k) => (typeof k.props.children === 'string' ? [k.props.children] : []));

beforeEach(() => Object.assign(mockHooks, { filled: true, fills: [], said: [] }));

describe('the delivery status line', () => {
  // The happy path has no line (owner, 2026-12-10): these use one that still shows.
  const render = () => ContactDeliveryStatus({ delivery: 'unknown', statusKey: 'contact.delivery.unknown', codeEpoch: 3 }) as El;

  it('is a polite region, refilled per code, announced on iOS per code and status (M5R2-03, -09)', () => {
    const el = render();
    expect(el.props.accessibilityLiveRegion).toBe('polite');
    expect(texts(el)).toEqual(['Your code may still arrive. Enter it when it does, or resend the code.']);
    expect(mockHooks.fills).toEqual([3]);
    expect(mockHooks.said).toEqual([['3:contact.delivery.unknown', 'Your code may still arrive. Enter it when it does, or resend the code.', ['ios']]]);
  });

  it('holds nothing until the settle fills it, and keeps its line height', () => {
    mockHooks.filled = false;
    const el = render();
    expect(texts(el)).toEqual([]);
    expect((el.props.style as { minHeight: number }).minHeight).toBe(20);
  });
});

describe('the engine alert', () => {
  it('is an assertive region, empty until filled, and announces each new error on iOS (mutant R5)', () => {
    const el = ContactEngineAlert({ title: 'Back in a moment.' }) as El;
    expect(el.props.accessibilityLiveRegion).toBe('assertive');
    expect(kids(el).find((k) => k.type === 'UiAlert')?.props.title).toBe('Back in a moment.');
    expect(mockHooks.said).toEqual([['Back in a moment.', 'Back in a moment.', ['ios']]]);
    mockHooks.filled = false;
    expect(kids(ContactEngineAlert({ title: 'Back in a moment.' })).some((k) => k.type === 'UiAlert')).toBe(false);
  });
});

describe('a first-send refusal (M5R2-04)', () => {
  const field = (isEmail: boolean, error: string | null) =>
    ContactDestinationField({ isEmail, email: '', onEmailChange: () => undefined, onPhoneChange: () => undefined, error }) as El;
  const NOT_MOBILE = 'This number cannot receive verification codes. Use a mobile number.';

  it('phone: an assertive region under the field, announced on iOS', () => {
    const el = field(false, NOT_MOBILE);
    const region = kids(el).find((k) => k.props.accessibilityLiveRegion === 'assertive')!;
    expect(kids(region).map((k) => k.props.text).filter(Boolean)).toEqual([NOT_MOBILE]); // the ErrorLine
    expect(mockHooks.said).toEqual([[NOT_MOBILE, NOT_MOBILE, ['ios']]]);
  });

  it('phone: the region is there, empty, before any refusal', () => {
    const region = kids(field(false, null)).find((k) => k.props.accessibilityLiveRegion === 'assertive')!;
    expect(kids(region)).toHaveLength(1);
  });

  it('email: the input shows it as before, and it is announced on iOS and Android', () => {
    const el = field(true, "We can't send a code right now. Please wait a moment and try again.");
    expect(el.type).toBe('UiInput');
    expect(el.props.error).toBe("We can't send a code right now. Please wait a moment and try again.");
    expect(mockHooks.said[0]![2]).toEqual(['ios', 'android']);
  });
});
