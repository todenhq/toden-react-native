import type { ReactElement } from 'react';

import { defaultText } from '../i18n/translate';
import { SEND_NEW_CODE_LABEL } from '../lib/contact-code-state';
import { sendNewPrimary } from '../lib/contact-engine-copy';

// ─── The "Send a new code" primary's words and name (round 4, A11Y-02) ───────
//
// In engine mode the primary reads its label through t() (`contact.code.sendNew`)
// and builds its waiting name from that same label, so an organisation that
// renames it sees the rename in both. Legacy keeps 4.5.0's fixed English
// constant. ContactActions renders whatever label the step hands it.

const mockT = { rename: null as string | null };
jest.mock('react-native', () => ({ View: 'View' })
);
jest.mock('../i18n/useText', () => ({
  useText: () => (key: string) => (jest.requireActual('../i18n/translate') as typeof import('../i18n/translate')).defaultText(key),
}));
jest.mock('../components/UiButton', () => ({ UiButton: 'UiButton' }));
jest.mock('../screens/ContactFooterNote', () => ({ ContactFooterNote: 'ContactFooterNote' }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ContactActions } = require('../screens/ContactActions') as typeof import('../screens/ContactActions');

const t = (key: string) => (key === 'contact.code.sendNew' && mockT.rename ? mockT.rename : defaultText(key));
beforeEach(() => (mockT.rename = null));

type El = ReactElement<Record<string, unknown>>;
const kids = (el: unknown): El[] => {
  if (Array.isArray(el)) return el.flatMap(kids);
  if (!el || typeof el !== 'object' || !('props' in el)) return [];
  return [el as El, ...kids((el as El).props.children)];
};

describe('the send-new primary label', () => {
  it('has a default wording in this SDK, the web one', () => {
    expect(defaultText('contact.code.sendNew')).toBe('Send a new code');
  });

  it('reads the key in engine mode, and names a waiting primary from that same label', () => {
    expect(sendNewPrimary(true, false, t)).toEqual({ label: 'Send a new code', name: undefined });
    expect(sendNewPrimary(true, true, t)).toEqual({ label: 'Send a new code', name: 'Send a new code, not available yet' });
  });

  it('follows a renamed label in engine mode', () => {
    mockT.rename = 'Get another code';
    expect(sendNewPrimary(true, true, t)).toEqual({ label: 'Get another code', name: 'Get another code, not available yet' });
  });

  it('reads the same key in legacy mode, so the label is translated there too', () => {
    expect(sendNewPrimary(false, false, t)).toEqual({ label: SEND_NEW_CODE_LABEL, name: undefined });
    mockT.rename = 'Get another code';
    expect(sendNewPrimary(false, false, t)).toEqual({ label: 'Get another code', name: undefined });
  });

  it('ContactActions shows the label the step hands it on a used-up primary', () => {
    const tree = ContactActions({
      hasChallenge: true, codeUsedUp: true, sendNewLabel: 'Get another code', busy: false, disabled: false,
      required: true, isEmail: false, onPrimary: () => undefined, onSkip: () => undefined,
    });
    const button = kids(tree).find((k) => k.type === 'UiButton')!;
    expect(button.props.label).toBe('Get another code');
  });
});
