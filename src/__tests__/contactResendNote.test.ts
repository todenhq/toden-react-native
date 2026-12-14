import type { ReactElement } from 'react';

import type { EngineView } from '../lib/contact-engine-view';

// ─── The resend note reaches TalkBack (round 4 decision 6, A11Y-03) ──────────
//
// The limit, paused and budget notes replace the resend button and are not
// alerts. On Android the note sits in a POLITE live region that mounts empty
// and is filled after the 150 ms settle, so TalkBack hears it as a change;
// a different note refills it. iOS has no live regions: it hears the
// announce call (contactEngineReadyNotes.test.ts). Components are called as
// the functions they are, with the settle hook mocked, as in
// contactEngineRegions.test.ts.

const mockHooks = { filled: true, fills: [] as unknown[] };
jest.mock('../components/UiButton', () => ({ UiButton: 'UiButton' }));
jest.mock('react-native', () => ({ View: 'View', Pressable: 'Pressable', Platform: { OS: 'android' } })
);
jest.mock('../screens/contactAnnounce', () => ({
  useFilledAfterSettle: (key?: unknown) => (mockHooks.fills.push(key ?? 0), mockHooks.filled),
}));
jest.mock('../components/runtime', () => ({ useTheme: () => ({ colors: { textMuted: '#M', primary: '#P' } }) }));
jest.mock('../i18n/useText', () => ({
  useText: () => (jest.requireActual('../i18n/translate') as typeof import('../i18n/translate')).defaultText,
}));
jest.mock('../components/Typography', () => ({ UiText: 'UiText' }));

/* eslint-disable @typescript-eslint/no-require-imports */
const { ContactResendControl, ContactResendNote } = require('../screens/ContactResendControl') as typeof import('../screens/ContactResendControl');
/* eslint-enable @typescript-eslint/no-require-imports */

type El = ReactElement<Record<string, unknown>>;
const kids = (el: unknown): El[] => {
  if (Array.isArray(el)) return el.flatMap(kids);
  if (!el || typeof el !== 'object' || !('props' in el)) return [];
  return [el as El, ...kids((el as El).props.children)];
};
const texts = (el: unknown) => kids(el).flatMap((k) => (typeof k.props.children === 'string' ? [k.props.children] : []));

const LIMIT = 'No more codes can be sent. Enter the last code you received.';
const view = (resendNoteKey: string): EngineView => ({
  mode: 'engine', challengeId: 'chal_1', channel: 'sms', smsFallback: false, textInsteadOpen: true, delivery: 'accepted', statusKey: null,
  resend: 'hidden', resendSeconds: null, resendNoteKey, resendTap: 'none', errorKey: null, errorWaitSeconds: null, expired: false,
  primary: 'verify', codeField: 'enabled', expiresAt: null, codeLength: 6,
});

beforeEach(() => Object.assign(mockHooks, { filled: true, fills: [] }));

describe('the resend note', () => {
  it('the control renders the note with its words when resend is hidden behind a note', () => {
    const el = ContactResendControl({ view: view('contact.delivery.resendLimit'), busy: false, onResend: () => undefined }) as El;
    expect(el.type).toBe(ContactResendNote);
    expect(el.props.text).toBe(LIMIT);
  });

  it('is a polite region, never an alert, filled after the settle for its words', () => {
    const el = ContactResendNote({ text: LIMIT }) as El;
    expect(el.props.accessibilityLiveRegion).toBe('polite');
    expect(el.props.accessibilityRole).toBeUndefined();
    expect(texts(el)).toEqual([LIMIT]);
    expect(mockHooks.fills).toEqual([LIMIT]);
  });

  it('mounts empty until the settle', () => {
    mockHooks.filled = false;
    const el = ContactResendNote({ text: LIMIT }) as El;
    expect(el.props.accessibilityLiveRegion).toBe('polite');
    expect(texts(el)).toEqual([]);
  });
});
