import { offeredPhoneChannels, type PhoneOtpChannel } from './contact';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

// ─── The WhatsApp choice on the phone step ──────────────────────────────────
//
// Core sends a phone code by WhatsApp only when the person chose it, on this
// screen, and keeps evidence of what they saw: the notice id, its locale, the
// SHA-256 of the notice's exact text, when it was shown and whether an SMS
// fallback line was shown. WhatsApp is the default (user decision 2026-12-13):
// under the number one row says which channel sends the code ("Send the code
// by WhatsApp", with Change), and the main button reads "Send code on
// WhatsApp" while WhatsApp is chosen. A press of that button is the opt-in
// (tap to consent), so the text Core records as shown is its label, with no
// organisation name in it. With SMS chosen the button is the ordinary "Send
// code" and sends no opt-in. `fallbackShown` is always false. Each notice
// names one sender: Toden's (`whatsapp_otp_toden_v4`, Toden's own WhatsApp
// sender) or the organisation's (`whatsapp_otp_v4`, its own WhatsApp
// account), and a send checks the notice against who sends. The WhatsApp
// label is Core's words, byte for byte, and is not a customisable or
// translated text: shown in other words, the evidence would describe a choice
// the person never saw. Core holds these notices in English only (`en`) and
// refuses any other locale, so the label shows in English in every language
// until Core registers a translated notice; the row and its sheet are ordinary
// translated step texts. Changed wording is a new notice id in Core first (v3,
// "Send on WhatsApp" from the two-button choice, stays accepted for older
// SDKs). sdk-flutter/test/whatsapp_optin_vectors.json pins all of it for the
// three SDKs.
//
// Pure, so the rules are tested without mounting the step.

export const WHATSAPP_NOTICE_LOCALE = 'en';
export const TODEN_NOTICE_ID = 'whatsapp_otp_toden_v4';
export const ORGANISATION_NOTICE_ID = 'whatsapp_otp_v4';
/** The main button's words while WhatsApp is chosen: fixed, since they are what the person agrees to. */
export const SEND_CODE_ON_WHATSAPP = 'Send code on WhatsApp';
/** Each notice's text: the button's label, since its press is the opt-in. */
const NOTICE_TEXTS: Record<string, string | undefined> = {
  [TODEN_NOTICE_ID]: SEND_CODE_ON_WHATSAPP,
  [ORGANISATION_NOTICE_ID]: SEND_CODE_ON_WHATSAPP,
};
/** The served senders that can carry a WhatsApp code; any of them makes WhatsApp the default. */
const SERVED_SENDERS = ['toden', 'organisation', 'simulated'];
/** The order the channels show in: WhatsApp first, as Core tries them. */
const CHANNEL_ORDER: PhoneOtpChannel[] = ['whatsapp', 'sms'];
/** The code screen's way to SMS after a WhatsApp code (a translated step text). */
export const TEXT_ME_INSTEAD_KEY = 'contact.code.textInstead';

/** The alert key for Core's 422 `whatsapp_unavailable` (the web catalogue's key). */
export const WHATSAPP_UNAVAILABLE_KEY = 'contact.error.whatsappUnavailable';
/** The alert key for Core's 400 `consent_notice_retired` / `consent_notice_unknown` (the web catalogue's key). */
export const WHATSAPP_NOTICE_REFUSED_KEY = 'contact.error.whatsappNoticeRefused';

/** Who to contact when the organisation's name is unknown (English; shown as ORG_FALLBACK_NAME_KEY). */
export const WHATSAPP_UNAVAILABLE_FALLBACK_NAME = 'the organisation that asked you to verify';
export const ORG_FALLBACK_NAME_KEY = 'contact.error.orgFallbackName';

/** Who to contact when WhatsApp is unavailable: the served name, else the host's, else a plain description. */
export function contactOrgName(served: unknown, host: unknown): string {
  for (const name of [served, host]) if (typeof name === 'string' && name.trim() !== '') return name.trim();
  return WHATSAPP_UNAVAILABLE_FALLBACK_NAME;
}

/** The organisation's name for a text, with the plain description in the flow's language. */
const orgNameIn = (orgName: string, t: TextFn): string =>
  orgName === WHATSAPP_UNAVAILABLE_FALLBACK_NAME ? t(ORG_FALLBACK_NAME_KEY) : orgName;

/** Core refused the WhatsApp notice: its words when the step offers SMS. */
export const whatsappNoticeRefusedText = (t: TextFn = defaultText): string => t(WHATSAPP_NOTICE_REFUSED_KEY);
/** Its words on a WhatsApp-only step, which has no SMS to offer. */
export const whatsappNoticeRefusedNoSmsText = (orgName: string, t: TextFn = defaultText): string =>
  t('contact.error.whatsappNoticeRefusedNoSms', { orgName: orgNameIn(orgName, t) });

/** The alert when Core cannot send by WhatsApp and the workflow has no other channel. */
export const whatsappUnavailableText = (orgName: string, t: TextFn = defaultText): string =>
  t(WHATSAPP_UNAVAILABLE_KEY, { orgName: orgNameIn(orgName, t) });
/** The same refusal when the step offers SMS: choosing SMS under Change is the way on. */
export const whatsappUnavailableUseSmsText = (t: TextFn = defaultText): string => t('contact.error.whatsappUnavailableUseSms');

/** Who sends WhatsApp codes for the step: Toden's sender, or the organisation's own account. */
export type WhatsappSenderKind = 'toden' | 'organisation';

/** The notice the person agrees to by pressing "Send code on WhatsApp": its id and text. */
export interface WhatsappNotice {
  noticeId: string;
  text: string;
}

/** The phone step's settings these rules read. */
export interface WhatsappOfferConfig {
  channels?: string[] | null;
  /** A country's own channel list (ISO alpha-2 to channels), served as the workflow saved it. */
  countryChannels?: Record<string, string[] | null | undefined> | null;
  consent?: { whatsappOptIn?: boolean | null } | null;
  /** Served by Core (`phoneVerification.whatsappSender`): `organisation` when the step sends from the organisation's own WhatsApp account; `toden` or `simulated` (Sandbox, Development) otherwise. */
  whatsappSender?: string | null;
}

/**
 * The sender the notice names: the organisation's own account only when Core
 * says so, else Toden's. That includes `simulated`, the pretend sender of
 * Sandbox and Development, and anything unknown.
 */
export function whatsappSenderKind(served: unknown): WhatsappSenderKind {
  return served === 'organisation' ? 'organisation' : 'toden';
}

/** A notice's exact words: Core digests the same text. */
export function whatsappNoticeText(noticeId: string): string {
  return NOTICE_TEXTS[noticeId] ?? '';
}

/**
 * The channels a number of `country` can get, WhatsApp first: the country's
 * own served list when it has one, else the served `channels`. Unknown values
 * are dropped and the list is never empty (SMS). Core lists WhatsApp only
 * when it can route a WhatsApp code for the step.
 */
export function phoneChannelsFor(config: WhatsappOfferConfig | null | undefined, country?: string | null): PhoneOtpChannel[] {
  const own = country ? config?.countryChannels?.[country.toUpperCase()] : undefined;
  const listed = Array.isArray(own) && own.length > 0 ? own : config?.channels;
  const offered = offeredPhoneChannels(listed);
  return CHANNEL_ORDER.filter((c) => offered.includes(c));
}

/**
 * WhatsApp is on offer when the channels for the number list it. The
 * workflow's `consent.whatsappOptIn` setting alone does not offer it.
 */
export function whatsappOffered(config: WhatsappOfferConfig | null | undefined, country?: string | null): boolean {
  return phoneChannelsFor(config, country).includes('whatsapp');
}

/**
 * The notice for the step, or null when WhatsApp is not on offer (the step
 * then sends by SMS). It names no organisation, so it needs no served name.
 */
export function whatsappNotice(config: WhatsappOfferConfig | null | undefined, country?: string | null): WhatsappNotice | null {
  if (!whatsappOffered(config, country)) return null;
  const noticeId = whatsappSenderKind(config?.whatsappSender) === 'organisation' ? ORGANISATION_NOTICE_ID : TODEN_NOTICE_ID;
  return { noticeId, text: whatsappNoticeText(noticeId) };
}

/**
 * The channel the step starts on, and starts on again when the country
 * changes: WhatsApp when it is on offer and either Core served who sends it
 * (toden, organisation or simulated) or it is the only channel offered; else
 * the first other channel, else SMS.
 */
export function initialPhoneChannel(config: WhatsappOfferConfig | null | undefined, country?: string | null): PhoneOtpChannel {
  const offered = phoneChannelsFor(config, country);
  const served = typeof config?.whatsappSender === 'string' && SERVED_SENDERS.includes(config.whatsappSender);
  if (offered.includes('whatsapp') && (served || offered.length === 1)) return 'whatsapp';
  return offered.find((c) => c !== 'whatsapp') ?? 'sms';
}

/** SMS can carry the code: "Text me instead" shows, and SMS is in the Change sheet. */
export function smsFallbackOffered(config: WhatsappOfferConfig | null | undefined, country?: string | null): boolean {
  return phoneChannelsFor(config, country).includes('sms');
}

/**
 * What the phone step offers around the channel, from the person's choice
 * (`via`) and the channel Core says carried the code (`shown`):
 * - `showsChoice`: the channel row and the consent button replace the Send
 *   button whenever there is a notice, that is whenever WhatsApp is offered.
 * - `otherChannel`: "Text me instead" after WhatsApp, where SMS is offered;
 *   WhatsApp again after Core fell back to SMS, only for a person who pressed
 *   "Send code on WhatsApp", since a WhatsApp send needs that press first.
 */
export function phoneChannelChoice(
  config: WhatsappOfferConfig | null | undefined,
  notice: WhatsappNotice | null,
  via: PhoneOtpChannel,
  shown: PhoneOtpChannel,
  country?: string | null,
): { showsChoice: boolean; otherChannel: PhoneOtpChannel | null } {
  const otherChannel = shown === 'whatsapp'
    ? (smsFallbackOffered(config, country) ? 'sms' : null)
    : notice && via === 'whatsapp' ? 'whatsapp' : null;
  return { showsChoice: notice !== null, otherChannel };
}

/**
 * `consent` for `/contact/send`: present only for a WhatsApp send the person
 * chose by pressing "Send code on WhatsApp". `fallbackShown` is always false: the step
 * shows no fallback line (owner decision, 2026-12-10).
 */
export function whatsappConsent(via: PhoneOtpChannel, notice: WhatsappNotice | null, shownAt: Date) {
  if (via !== 'whatsapp' || !notice) return undefined;
  return {
    whatsappOptIn: {
      noticeId: notice.noticeId, locale: WHATSAPP_NOTICE_LOCALE, shownAt: shownAt.toISOString(), fallbackShown: false,
    },
  };
}
