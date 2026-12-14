// ─── The phone step's WhatsApp and credit texts (SDK 4.9.0) ──────────────────
//
// The web catalogue's keys (i18n/groups/contact-code.ts), so every SDK
// translates them from the same English. Not the notice, its two buttons or
// its fallback line: those are Core's words and stay in English
// (config/whatsapp-optin.ts). Part of ENGLISH_TEXTS (i18n/english.ts).

export const CONTACT_WHATSAPP_TEXTS: Readonly<Record<string, string>> = {
  'contact.code.textInstead': 'Get it by SMS',
  'contact.error.whatsappUnavailable': "We can't send codes by WhatsApp right now. Please try again later or contact {orgName}.",
  'contact.error.whatsappUnavailableUseSms': "WhatsApp isn't available for this number. Please get your code by text message instead.",
  'contact.error.whatsappNoticeRefused': "We couldn't send your code by WhatsApp. Please get it by text message instead.",
  'contact.error.whatsappNoticeRefusedNoSms':
    "We couldn't send your code by WhatsApp right now. Please try again later or contact {orgName}.",
  'contact.error.orgFallbackName': 'the organisation that asked you to verify',
  'contact.error.cannotSendNow': "We can't send a code right now. Please try again later or contact {orgName}.",
  'contact.error.cannotSendNowNoName': "We can't send a code right now. Please try again later.",
};
