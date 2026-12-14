// ─── The phone code engine's words (SDK 4.9.0) ───────────────────────────────
//
// The delivery status line, the resend control and the engine's alerts. Keys
// and English are the shared vectors' `texts` (sdk-flutter/test/
// contact_engine_vectors.json), byte for byte; the web SDK holds the same
// keys in i18n/groups/contact-delivery.ts. None is customisable: they are
// status lines and errors, so they read as the SDK wrote them (the three
// precedence keys still take a customer override, lib/contact-engine-copy.ts).
// UK English, no em dashes, no provider names.
//
// Part of ENGLISH_TEXTS (i18n/english.ts), below every other list. Kept out of STEP_TEXTS on purpose:
// stepTexts.test.ts checks those against the listed web group files. The six
// keys the web catalogue already had keep this SDK's hard-coded first-send
// wording (services/contactErrors.ts), which is the same words.

export const CONTACT_DELIVERY_TEXTS: Readonly<Record<string, string>> = {
  // No line while a code is on its way or sent (owner, 2026-12-10): only news the person must know.
  'contact.delivery.smsFallbackSent': "We've sent your code by text message instead.",
  'contact.delivery.expired': 'This code has expired. Send a new one.',
  // Not confirmed is never failed: the code may still arrive, and it still works.
  'contact.delivery.unknown': 'Your code may still arrive. Enter it when it does, or resend the code.',
  'contact.delivery.unknownNoResend': 'Your code may still arrive. Enter it when it does.',
  'contact.delivery.unknownSendNew': 'We could not confirm delivery yet. Wait a moment or send a new code.',
  'contact.delivery.unknownWhatsapp': 'Your code may still arrive on WhatsApp. Enter it when it does, or resend the code.',
  'contact.delivery.unknownWhatsappNoResend': 'Your code may still arrive on WhatsApp. Enter it when it does.',
  'contact.delivery.failed': 'We could not send the code. Resend the code to try again.',
  'contact.delivery.failedNoResend': 'We could not send the code.',
  'contact.delivery.failedSendNew': 'We could not send the code. Send a new code to try again.',
  // Core's `delivery.reason` `sms_fallback_refused`: neither WhatsApp nor the text message that should follow it worked.
  'contact.delivery.failedFallbackRefused':
    'We could not send your code by WhatsApp or by text message. Resend the code to try again.',
  'contact.delivery.failedFallbackRefusedNoResend': 'We could not send your code by WhatsApp or by text message.',
  'contact.delivery.failedFallbackRefusedSendNew':
    'We could not send your code by WhatsApp or by text message. Send a new code to try again.',
  // The control's own label leads, so a renamed label reads "Send again in 0:25" (round 4, A11Y-02).
  'contact.delivery.resendIn': '{label} in {time}',
  // The suffix of a waiting control's name: "{its visible label}, not available yet" (the name holds the visible label, not the ticking time).
  'contact.a11y.notAvailableYet': 'not available yet',
  'contact.delivery.resendReady': 'You can resend the code now.',
  // Said instead when the only control is the "Send a new code" primary (round 4, A11Y-01).
  'contact.delivery.sendNewReady': 'You can send a new code now.',
  'contact.delivery.resendLimit': 'No more codes can be sent. Enter the last code you received.',
  'contact.delivery.resendPaused': 'Codes cannot be resent right now. Enter the last code you received.',
  'contact.error.countryNotSupported': 'Phone verification is not available for numbers in this country yet.',
  'contact.error.numberTypeNotSupported': 'This number cannot receive verification codes. Use a mobile number.',
  'contact.error.engineUnavailable': 'Phone codes are briefly unavailable. Try again in a moment.',
  'contact.error.codeAlreadyUsed': 'This code has already been used. Send a new code to continue.',
  'contact.error.codeAlreadySent': 'A code was already sent to this number. Enter that code to continue.',
  'contact.error.resendInstead':
    'We cannot start a new code for this number yet. Resend the code instead.',
  'contact.error.sendNotYet': 'We cannot send a new code to this number yet. Try again in a few minutes.',
  'contact.error.codeInvalid': 'This code is no longer valid. Request a new one.',
  'contact.error.codeExpired': 'This code has expired. Request a new one.',
  'contact.error.rateLimited': "We can't send a code right now. Please wait a moment and try again.",
  // Why Core would not send a code (lib/contact-rate-limit.ts): a known wait counts down.
  'contact.error.waitSecond': 'A code was just sent to this number. You can ask for a new one in {count} second.',
  'contact.error.waitSeconds': 'A code was just sent to this number. You can ask for a new one in {count} seconds.',
  'contact.error.waitMinute': 'A code was just sent to this number. You can ask for a new one in {count} minute.',
  'contact.error.waitMinutes': 'A code was just sent to this number. You can ask for a new one in {count} minutes.',
  'contact.error.destinationLimit': 'This number has had several codes recently. Please wait a few minutes and try again.',
  'contact.error.sessionCodeLimit': "You've reached the number of codes for this verification. Please start again or contact {orgName}.",
  'contact.error.limitedTryLater': "We can't send a code right now. Please try again in a few minutes.",
  'contact.error.sendFailed': 'We could not send the code. Please try again.',
  'contact.error.network': 'Network error. Check your connection and try again.',
  'contact.error.generic': 'Something went wrong. Please try again.',
};
