// ---------------------------------------------------------------------------
// Fixed texts for the phone step's channel row ("Send the code by WhatsApp",
// with Change) and its Change sheet (screens/ContactSendByRow.tsx). Not
// customisable: the row only names the channel, and the main button's
// WhatsApp words are Core's own (config/whatsapp-optin.ts). The channel names
// and hints are the step's existing `contact.channel.*` texts. The same keys
// and wording as the web and Flutter SDKs.
// ---------------------------------------------------------------------------

/** Key to its English wording. */
export const CONTACT_SEND_BY_FIXED_TEXTS: Readonly<Record<string, string>> = {
  'contact.sendBy.label': 'Send the code by',
  'contact.sendBy.change': 'Change',
  'contact.sendBy.rowName': 'Send the code by {channel}, change',
  'contact.sendBy.sheetBody': 'Choose how you get your code',
};
