import type { ReactElement } from 'react';

import { contactEntryCopy } from '../config/contact';

// ─── The entry screen, laid out as the code screen (user, 2026-12-13) ──────
//
// The hero (the phone or the envelope) beside "Confirm your phone number" (or
// email) and a line naming only the channels offered, then the field, then
// the "Send the code by" row when there is a choice. The header keeps the
// title alone.

jest.mock('react-native', () => ({ View: 'View' })
);
jest.mock('../components/runtime', () => ({ useTheme: () => ({ colors: { textSecondary: '#S' } }) }));
jest.mock('../components/Typography', () => ({ UiText: 'UiText' }));
jest.mock('../components/UiAlert', () => ({ UiAlert: 'UiAlert' }));
jest.mock('../components/StaggerIn', () => ({ StaggerIn: 'StaggerIn' }));
jest.mock('../screens/BackgroundAskParts', () => ({ AskHero: 'AskHero' }));
jest.mock('../screens/ContactDestinationField', () => ({ ContactDestinationField: 'ContactDestinationField' }));
jest.mock('../screens/ContactSendByRow', () => ({ ContactSendByRow: 'ContactSendByRow' }));
jest.mock('../i18n/useText', () => ({
  useText: () => (jest.requireActual('../i18n/translate') as typeof import('../i18n/translate')).defaultText,
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ContactEntryPanel } = require('../screens/ContactEntryPanel') as typeof import('../screens/ContactEntryPanel');

type El = ReactElement<Record<string, unknown>>;
const kids = (el: unknown): El[] => {
  if (Array.isArray(el)) return el.flatMap(kids);
  if (!el || typeof el !== 'object' || !('props' in el)) return [];
  return [el as El, ...kids((el as El).props.children)];
};

const render = (over: Partial<Parameters<typeof ContactEntryPanel>[0]> = {}) =>
  ContactEntryPanel({
    isEmail: false, recovery: false, email: '', onEmailChange: () => undefined, onPhoneChange: () => undefined,
    error: null, disabled: false, offeredChannels: ['whatsapp', 'sms'], via: 'whatsapp', onPickChannel: () => undefined,
    copy: contactEntryCopy('phone', ['whatsapp', 'sms']), ...over,
  });

it('opens with the hero beside the title and what the code is for', () => {
  const tree = kids(render());
  expect(tree.find((k) => k.type === 'AskHero')!.props.icon).toBe('smartphone');
  const title = tree.find((k) => k.props.accessibilityRole === 'header')!;
  expect([title.props.variant, title.props.children]).toEqual(['heading2', 'Confirm your phone number']);
  expect(tree.some((k) => k.type === 'UiText' && k.props.children === "We'll send a code by WhatsApp or SMS to check it's yours.")).toBe(true);
  expect(kids(render({ isEmail: true })).find((k) => k.type === 'AskHero')!.props.icon).toBe('mail');
});

it('keeps the field and the "Send the code by" row, in that order', () => {
  const types = kids(render()).map((k) => k.type).filter((t) => t === 'ContactDestinationField' || t === 'ContactSendByRow');
  expect(types).toEqual(['ContactDestinationField', 'ContactSendByRow']);
});

it('names only the channels offered for the number, and keeps a business flow\'s own wording', () => {
  expect(contactEntryCopy('phone', ['whatsapp', 'sms']).intro).toBe("We'll send a code by WhatsApp or SMS to check it's yours.");
  expect(contactEntryCopy('phone', ['sms']).intro).toBe("We'll send a code by SMS to check it's yours.");
  expect(contactEntryCopy('phone', ['whatsapp']).intro).toBe("We'll send a code by WhatsApp to check it's yours.");
  expect(contactEntryCopy('email', [])).toEqual({ title: 'Confirm your email', intro: "We'll send a code to check this address is yours." });
  expect(contactEntryCopy('email', [], undefined, true)).toEqual({
    title: 'Confirm your business email',
    intro: "We'll send a one-time code to confirm this email address belongs to your business.",
  });
  expect(contactEntryCopy('phone', ['sms'], undefined, true)).toEqual({ title: 'Confirm your business phone number', intro: "We'll send a one-time code by SMS." });
});
