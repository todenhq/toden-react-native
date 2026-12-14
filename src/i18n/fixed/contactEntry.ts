// ---------------------------------------------------------------------------
// Fixed texts of the contact step's entry screen (screens/ContactEntryPanel.tsx),
// laid out as the code screen is (user, 2026-12-13, React Native): the title
// beside the hero and the line under it. The phone line names only the
// channels offered for the number (config/contact.ts contactEntryCopy). A
// scoped business flow keeps its business wording for the line
// (`contact.*.intro.business`) and has its own titles here.
// ---------------------------------------------------------------------------

/** Key to its English wording. */
export const CONTACT_ENTRY_FIXED_TEXTS: Readonly<Record<string, string>> = {
  'contact.entry.emailTitle': 'Confirm your email',
  'contact.entry.emailTitle.business': 'Confirm your business email',
  'contact.entry.emailIntro': "We'll send a code to check this address is yours.",
  'contact.entry.phoneTitle': 'Confirm your phone number',
  'contact.entry.phoneTitle.business': 'Confirm your business phone number',
  'contact.entry.phoneIntroBoth': "We'll send a code by WhatsApp or SMS to check it's yours.",
  'contact.entry.phoneIntroSms': "We'll send a code by SMS to check it's yours.",
  'contact.entry.phoneIntroWhatsapp': "We'll send a code by WhatsApp to check it's yours.",
};
