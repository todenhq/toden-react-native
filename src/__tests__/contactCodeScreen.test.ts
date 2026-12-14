import type { HookRunner } from './helpers/hookRunner';
import { contactMeta } from '../config/contact';
import {
  VERIFIED_BEAT_MS,
  cellPopDelay,
  changeNameKey,
  codeCellMotion,
  codeHintKey,
  codeSentCustomised,
  codeSentKey,
  companyName,
  enterCodeKey,
  formatContactDestination,
  privateCaption,
  sentByKey,
  testModeCode,
  verifiedKey,
} from '../lib/contact-code-screen';
import { defaultText } from '../i18n/translate';
import { CONTACT_CODE_SCREEN_FIXED_TEXTS } from '../i18n/fixed/contactCodeScreen';

// ─── The code screen's words and rules (user requests 2026-12-13) ───────────
//
// The title with the code's length, where to look (an organisation's own
// codeSent wording winning), the card's destination, channel and privacy
// words, Change's name, the test-mode code, the cells' motion and its
// reduced-motion path, and the confirmed beat.

jest.mock('react-native', () => ({ Platform: { OS: 'android' } })
);
jest.mock('react', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHookRunner } = jest.requireActual('./helpers/hookRunner') as typeof import('./helpers/hookRunner');
  const runner = createHookRunner();
  return { ...(jest.requireActual('react') as object), __runner: runner, useRef: runner.useRef, useState: runner.useState, useEffect: runner.useEffect };
});

/* eslint-disable @typescript-eslint/no-require-imports */
const runner = (require('react') as { __runner: HookRunner }).__runner;
const { useVerifiedBeat } = require('../screens/useVerifiedBeat') as typeof import('../screens/useVerifiedBeat');
/* eslint-enable @typescript-eslint/no-require-imports */

describe('the card and the line under the title', () => {
  it('shows the number in international format, an email as typed, and a number it cannot read as it came', () => {
    expect(formatContactDestination('phone', '+2348059958323')).toBe('+234 805 995 8323');
    expect(formatContactDestination('email', 'a@b.com')).toBe('a@b.com');
    expect(formatContactDestination('phone', '12')).toBe('12');
  });

  it('names the channel that carried the code', () => {
    expect([sentByKey('phone', 'whatsapp'), sentByKey('phone', 'sms'), sentByKey('email', null)].map((k) => defaultText(k)))
      .toEqual(['Sent on WhatsApp', 'Sent by SMS', 'Sent by email']);
  });

  it('names the organisation in the privacy row when its name is known', () => {
    const named = privateCaption(companyName(' Acme Bank ', 'Served'));
    expect(defaultText(named.key, { company: named.company })).toBe('No one from Toden or Acme Bank will ask for it.');
    expect(companyName(undefined, 'Served Ltd')).toBe('Served Ltd');
    expect(companyName(undefined, 'Toden')).toBeNull();
    expect(defaultText(privateCaption(companyName('', null)).key)).toBe('Don\u2019t share it with anyone.');
  });

  it("knows when the workflow rewords the old instruction, which then goes under the title", () => {
    expect(codeSentKey('phone', true)).toBe('contact.phone.codeSentAlphanumeric');
    expect(codeSentCustomised({ fr: { 'contact.phone.codeSent': 'Saisissez le code' } }, 'phone', false)).toBe(true);
    expect(codeSentCustomised({ en: { 'contact.phone.codeSent': '  ' } }, 'phone', false)).toBe(false);
    expect(codeSentCustomised({ en: { 'contact.phone.codeSent': 'x' } }, 'email', false)).toBe(false);
    expect(codeSentCustomised(undefined, 'phone', false)).toBe(false);
  });

  it('leaves the header subtitle empty once a code is out', () => {
    const challenge = { channel: 'phone' as const, via: 'sms' as const, destination: '+2348059958323' };
    expect(contactMeta('phone', { challenge, codeLength: 6 }).description).toBeNull();
  });
});

describe('the other words', () => {
  it('titles the screen with the real length, hints by channel and names Change and the confirmed line', () => {
    expect(defaultText(enterCodeKey(false), { codeLength: 6 })).toBe('Enter the 6-digit code');
    expect(defaultText(enterCodeKey(true), { codeLength: 8 })).toBe('Enter the 8-character code');
    expect([codeHintKey('phone', 'whatsapp'), codeHintKey('phone', 'sms'), codeHintKey('email', null)].map((k) => defaultText(k)))
      .toEqual(['Open WhatsApp to find your code.', 'Check your messages for your code.', 'Check your inbox and spam folder.']);
    expect([defaultText(changeNameKey('phone')), defaultText(changeNameKey('email'))]).toEqual(['Change phone number', 'Change email address']);
    expect([defaultText(verifiedKey('phone')), defaultText(verifiedKey('email'))]).toEqual(['Number confirmed', 'Email confirmed']);
    expect(defaultText('contact.code.textInstead')).toBe('Get it by SMS');
  });

  it('uses curly apostrophes, no em dash', () => {
    expect(CONTACT_CODE_SCREEN_FIXED_TEXTS['contact.codeScreen.privateNoCompany']).toBe('Don\u2019t share it with anyone.');
    expect(Object.values(CONTACT_CODE_SCREEN_FIXED_TEXTS).filter((v) => v.includes('—'))).toEqual([]);
  });
});

describe('the test-mode chip', () => {
  it("names Core's all-zero test code in Sandbox and Development only", () => {
    expect(testModeCode('SANDBOX', 6)).toBe('000000');
    expect(testModeCode('DEVELOPMENT', 4)).toBe('0000');
    expect(testModeCode('PRODUCTION', 6)).toBeNull();
    expect(testModeCode(null, 6)).toBeNull();
    expect(defaultText('contact.codeScreen.testModeBody', { code: '000000' })).toBe('Use 000000. No real code was sent.');
  });
});

describe('the cells’ motion', () => {
  it('pops, cascades, fades and shakes with motion, and does none of it under reduced motion', () => {
    expect(codeCellMotion(false)).toEqual({ pop: 160, stagger: 35, fade: 100, shake: 300, shakeDistance: 8, popFrom: 0.85 });
    expect(codeCellMotion(true)).toEqual({ pop: 0, stagger: 0, fade: 0, shake: 0, shakeDistance: 0, popFrom: 1 });
  });

  it('cascades a paste left to right from the first new cell, and never under reduced motion', () => {
    const motion = codeCellMotion(false);
    expect([2, 3, 4, 5].map((i) => cellPopDelay(i, 2, motion))).toEqual([0, 35, 70, 105]);
    expect(cellPopDelay(5, 0, codeCellMotion(true))).toBe(0);
  });
});

describe('the confirmed beat', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    runner.reset();
  });
  afterEach(() => jest.useRealTimers());

  it('shows the confirmed state, then moves on after the beat, not before', () => {
    const advance = jest.fn();
    runner.render(() => useVerifiedBeat(advance)).start();
    expect(runner.render(() => useVerifiedBeat(advance)).justVerified).toBe(true);
    jest.advanceTimersByTime(VERIFIED_BEAT_MS - 1);
    expect(advance).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(advance).toHaveBeenCalledTimes(1);
    expect(VERIFIED_BEAT_MS).toBe(700);
  });

  it('starts once, and moves nowhere once the step has gone', () => {
    const advance = jest.fn();
    const beat = runner.render(() => useVerifiedBeat(advance));
    beat.start();
    beat.start();
    runner.unmount();
    jest.advanceTimersByTime(VERIFIED_BEAT_MS * 2);
    expect(advance).not.toHaveBeenCalled();
  });
});
