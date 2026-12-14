import { parsePhoneNumberFromString } from 'libphonenumber-js/min';

import type { PhoneOtpChannel } from '../config/contact';

// ---------------------------------------------------------------------------
// The code screen's words and rules, phone and email (user requests,
// 2026-12-13; React Native lays it out as the chip intro):
// - the title with the code's real length, and where to look under it; an
//   organisation's own `codeSent` text still wins over that line;
// - the card: where the code went (the number in international format) with
//   the channel that carried it, and keeping the code private, naming the
//   organisation when its name is known;
// - in Sandbox and Development a test-mode callout naming Core's test code
//   (all zeros, the code's length);
// - the cells' motion, none under reduced motion;
// - a short beat on the confirmed state before the flow moves on.
// Pure, so jest pins it without a renderer.
// ---------------------------------------------------------------------------

/** How long the confirmed state shows before the flow moves on. */
export const VERIFIED_BEAT_MS = 700;

/** The destination as the field shows it: a number in international format, an email as typed. */
export function formatContactDestination(channel: 'email' | 'phone', destination: string): string {
  if (channel === 'email') return destination;
  return parsePhoneNumberFromString(destination)?.formatInternational() ?? destination;
}

/** The legacy instruction key, which an organisation may have reworded. */
export function codeSentKey(channel: 'email' | 'phone', alphanumeric: boolean): string {
  if (channel === 'email') return alphanumeric ? 'contact.email.codeSentAlphanumeric' : 'contact.email.codeSent';
  return alphanumeric ? 'contact.phone.codeSentAlphanumeric' : 'contact.phone.codeSent';
}

/** Whether the workflow's texts reword the legacy instruction in any language. */
export function codeSentCustomised(
  texts: Readonly<Record<string, Readonly<Record<string, string | null | undefined>> | null | undefined>> | null | undefined,
  channel: 'email' | 'phone',
  alphanumeric: boolean,
): boolean {
  const key = codeSentKey(channel, alphanumeric);
  return Object.values(texts ?? {}).some((byKey) => {
    const text = byKey?.[key];
    return typeof text === 'string' && text.trim() !== '';
  });
}

/** The title over the boxes, with the code's real length. */
export const enterCodeKey = (alphanumeric: boolean): string =>
  alphanumeric ? 'contact.codeScreen.enterCodeAlphanumeric' : 'contact.codeScreen.enterCode';

/** The card's caption for where the code went, by the channel Core says carried it. */
export function sentByKey(channel: 'email' | 'phone', via: PhoneOtpChannel | null): string {
  if (channel === 'email') return 'contact.codeScreen.sentByEmail';
  return via === 'whatsapp' ? 'contact.codeScreen.sentOnWhatsapp' : 'contact.codeScreen.sentBySms';
}

/** The privacy row's caption: naming the organisation when its name is known. */
export function privateCaption(company: string | null): { key: string; company?: string } {
  return company ? { key: 'contact.codeScreen.privateCompany', company } : { key: 'contact.codeScreen.privateNoCompany' };
}

/**
 * The organisation's name for the privacy row, in the header's order (components/useBranding.ts):
 * the host's appearance name, else the served one. None when unknown, or when it is Toden itself,
 * which the line already names.
 */
export function companyName(host: unknown, served: unknown): string | null {
  for (const name of [host, served]) {
    if (typeof name !== 'string' || name.trim() === '') continue;
    return name.trim().toLowerCase() === 'toden' ? null : name.trim();
  }
  return null;
}

/** The line under the title: where to look for the code. */
export function codeHintKey(channel: 'email' | 'phone', via: PhoneOtpChannel | null): string {
  if (channel === 'email') return 'contact.codeScreen.hintEmail';
  return via === 'whatsapp' ? 'contact.codeScreen.hintWhatsapp' : 'contact.codeScreen.hintSms';
}

/** Change's spoken name. */
export const changeNameKey = (channel: 'email' | 'phone'): string =>
  channel === 'email' ? 'contact.codeScreen.changeEmail' : 'contact.codeScreen.changePhone';

/** The confirmed line. */
export const verifiedKey = (channel: 'email' | 'phone'): string =>
  channel === 'email' ? 'contact.codeScreen.verifiedEmail' : 'contact.codeScreen.verifiedPhone';

/**
 * Core's test code in Sandbox and Development, all zeros of the code's
 * length (letters codes too), or null where the chip does not show.
 */
export function testModeCode(environment: string | null | undefined, codeLength: number): string | null {
  if (environment !== 'SANDBOX' && environment !== 'DEVELOPMENT') return null;
  return '0'.repeat(Math.max(0, codeLength));
}

/** The cells' motion in ms: a pop, a cascade step, a fade and a shake; all zero under reduced motion. */
export interface CodeCellMotion {
  pop: number;
  stagger: number;
  fade: number;
  shake: number;
  /** The shake's reach either side, in points. */
  shakeDistance: number;
  /** The pop's starting scale. */
  popFrom: number;
}

export function codeCellMotion(reduceMotion: boolean): CodeCellMotion {
  return reduceMotion
    ? { pop: 0, stagger: 0, fade: 0, shake: 0, shakeDistance: 0, popFrom: 1 }
    : { pop: 160, stagger: 35, fade: 100, shake: 300, shakeDistance: 8, popFrom: 0.85 };
}

/** The delay before cell `index` pops when `from` cells were filled before: the cascade of a paste. */
export function cellPopDelay(index: number, from: number, motion: CodeCellMotion): number {
  return Math.max(0, index - from) * motion.stagger;
}
