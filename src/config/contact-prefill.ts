import { parsePhoneNumberFromString } from 'libphonenumber-js/min';

/**
 * PURE. A phone number the contact step opens on (the one the organisation
 * passed as `userData.phone`, 2026-11-30), with whether it can be sent to as it
 * stands. Mirrors the web SDK's seededPhone and Flutter's seededPhone.
 */
export function seededPhone(value: string | null | undefined): { e164: string; isValid: boolean } {
  const parsed = value ? parsePhoneNumberFromString(value) : undefined;
  return parsed ? { e164: parsed.number, isValid: parsed.isValid() } : { e164: '', isValid: false };
}
