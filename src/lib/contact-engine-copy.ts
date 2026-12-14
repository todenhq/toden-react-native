// ─── The engine's alert copy, and who owns it ─────────────────────────────────
//
// Who owns an alert's words depends on the call, not the code. A send refusal
// keeps today's describer (services/contactErrors.ts), so the first send
// reads exactly as 4.5.0. Resend answers are reducer-owned and read through
// `t()`. Three keys take the server's own `message` (UK English, end-user
// safe): a phone number Core cannot serve, and the engine briefly down. For
// those a customer's override still wins, read straight from `texts` because
// error keys are not customisable through `resolveText`. The server's message
// is shown only when it is 1 to 200 characters after trimming, otherwise our
// own words are (round 5, F5), and the shown text is the trimmed one (round 6, SEC6-05). Design M5 5.2.

import { CANNOT_SEND_NOW_KEY, cannotSendNowText, describeSendError } from '../services/contactErrors';
import {
  WHATSAPP_NOTICE_REFUSED_KEY,
  whatsappNoticeRefusedText,
  whatsappNoticeRefusedNoSmsText,
  WHATSAPP_UNAVAILABLE_KEY,
  WHATSAPP_UNAVAILABLE_FALLBACK_NAME,
  whatsappUnavailableUseSmsText,
  whatsappUnavailableText,
} from '../config/whatsapp-optin';
import { SEND_NEW_CODE_KEY } from './contact-code-state';
import { RATE_LIMIT_KEYS, errorNow } from './contact-rate-limit';
import type { TextFn, WorkflowTexts } from '../i18n/types';
import type { DeliveryStatus } from './contact-engine-answer';
import type { EngineError } from './contact-engine-model';
import type { IconName } from '../components/icons/names';

/** The only keys whose server `message` is ever shown. */
export const SERVER_MESSAGE_KEYS: ReadonlySet<string> = new Set([
  'contact.error.countryNotSupported',
  'contact.error.numberTypeNotSupported',
  'contact.error.engineUnavailable',
]);

const usable = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value : undefined;

/** The longest server `message` shown, after trimming (round 5, M5R4-COPY-F5). */
export const SERVER_MESSAGE_MAX = 200;

/** Core's sentence, trimmed (the string that was measured), when it is 1 to 200 characters once trimmed; otherwise ours is used (as on web and Flutter). */
const serverSentence = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length >= 1 && trimmed.length <= SERVER_MESSAGE_MAX ? trimmed : undefined;
};

/** Customer override (own language, then English), then a usable server message, then ours. */
export function refusalText(args: {
  key: string;
  serverMessage: string | null | undefined;
  texts?: WorkflowTexts | null;
  language?: string;
  t: TextFn;
}): string {
  const { key, serverMessage, texts, language = 'en', t } = args;
  return usable(texts?.[language]?.[key]) ?? usable(texts?.en?.[key]) ?? serverSentence(serverMessage) ?? t(key);
}

export interface EngineCopy {
  t: TextFn;
  texts?: WorkflowTexts | null;
  language?: string;
  /** The organisation the WhatsApp refusal tells the person to contact. */
  orgName?: string;
  /** The phone step offers SMS (the served channels list it). Unset counts as offered. */
  smsOffered?: boolean;
}

/** The words for the step's one alert at `nowMs` (a send limit's wait counts down), or null to clear it. */
export function engineErrorTextAt(error: EngineError | null, nowMs: number, copy: EngineCopy): string | null {
  const shown = errorNow(error, nowMs);
  return shown.count === undefined ? engineErrorText(shown.error, copy) : copy.t(shown.error!.key, { count: shown.count });
}

/** The words for the step's one alert, or null to clear it. */
export function engineErrorText(error: EngineError | null, copy: EngineCopy): string | null {
  if (!error) return null;
  if (error.source === 'legacy') return describeSendError(error.cause, copy.t);
  // A verification that has had all its codes: the person can start again or ask the organisation.
  if (error.key === RATE_LIMIT_KEYS.session) {
    return copy.t(error.key, { orgName: copy.orgName ?? WHATSAPP_UNAVAILABLE_FALLBACK_NAME });
  }
  if (error.key === WHATSAPP_UNAVAILABLE_KEY) {
    return copy.smsOffered === true
      ? whatsappUnavailableUseSmsText(copy.t)
      : whatsappUnavailableText(copy.orgName ?? WHATSAPP_UNAVAILABLE_FALLBACK_NAME, copy.t);
  }
  // With no organisation name to give, the "contact them" clause is left out.
  if (error.key === CANNOT_SEND_NOW_KEY) {
    return cannotSendNowText(copy.orgName === WHATSAPP_UNAVAILABLE_FALLBACK_NAME ? null : copy.orgName, copy.t);
  }
  if (error.key === WHATSAPP_NOTICE_REFUSED_KEY) {
    return copy.smsOffered === false
      ? whatsappNoticeRefusedNoSmsText(copy.orgName ?? WHATSAPP_UNAVAILABLE_FALLBACK_NAME, copy.t)
      : whatsappNoticeRefusedText(copy.t);
  }
  if (SERVER_MESSAGE_KEYS.has(error.key)) {
    return refusalText({ key: error.key, serverMessage: error.serverMessage, texts: copy.texts, language: copy.language, t: copy.t });
  }
  return copy.t(error.key);
}

export interface DeliveryLook {
  /** `null` is the spinner (a static timer under reduced motion). */
  icon: IconName | null;
  tone: 'muted' | 'success' | 'error';
}

/** Lines that are news rather than a delivery state: Core texted the code instead, or the code expired. */
const INFO_LINES: ReadonlySet<string> = new Set(['contact.delivery.smsFallbackSent', 'contact.delivery.expired']);

/** The look of a status line: muted info for news, else the delivery's own. */
export const statusLook = (delivery: DeliveryStatus | null, statusKey: string): DeliveryLook =>
  INFO_LINES.has(statusKey) || delivery === null ? { icon: 'info', tone: 'muted' } : deliveryLook(delivery);

/** Icon plus word, never colour alone. Unknown is muted info, not amber (contrast). */
export function deliveryLook(status: DeliveryStatus): DeliveryLook {
  switch (status) {
    case 'pending':
      return { icon: null, tone: 'muted' };
    case 'accepted':
      return { icon: 'circle-check', tone: 'success' };
    case 'failed':
      return { icon: 'alert', tone: 'error' };
    default:
      return { icon: 'info', tone: 'muted' };
  }
}

/**
 * A waiting control's screen-reader name: its visible ready label first, then
 * "not available yet" (round 3, M5R2-08). Built from the label as shown, which
 * an organisation may rename, so the name holds the visible label. It does not
 * hold the ticking time ("Resend code in 0:25"), on purpose, so a screen reader
 * does not announce every second (round 5, F3); this is not full WCAG 2.5.3
 * conformance and is not claimed as such.
 */
export const waitingName = (label: string, t: TextFn): string => `${label}, ${t('contact.a11y.notAvailableYet')}`;

/**
 * The "Send a new code" primary's words, and its name while it waits (round
 * 4, A11Y-02): one label for both, so the name holds the visible label. Both
 * modes read `contact.code.sendNew` through `t()`, so it is translated (4.9.0;
 * in English it is 4.5.0's words). `contact.code.sendNew` is a step text, not a
 * customisable one: an integrator cannot rename this button (round 5, F1).
 * The key an integrator CAN override is `contact.code.resend`, which renames
 * the Resend control and its countdown and name (`waitingName`).
 */
export function sendNewPrimary(engineMode: boolean, waits: boolean, t: TextFn): { label: string; name: string | undefined } {
  const label = t(SEND_NEW_CODE_KEY);
  return { label, name: waits ? waitingName(label, t) : undefined };
}
