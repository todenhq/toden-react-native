import type { AddressCollectionConfig } from '../types/workflow';
import type { AddressState } from '../store/state';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

// Per-field modes for the typed details-sheet fields — the CLIENT MIRROR of
// the server's lib/workflows/address-fields.ts (kyc-core) and of the web
// SDK's steps/address/address-field-modes.ts. Keep the resolution rule in
// lockstep: the legacy propertyFields group switch is the default for every
// typed field, propertyFields 'required' requires the house/flat NUMBER, and
// fields.<key> overrides per key. The three mirrors share one vector file
// (sdk-flutter/test/address_field_modes_vectors.json).
//
// Why it matters here: the server 422s a submission whose required fields
// never arrived. Without this mirror a mobile applicant walked the whole
// flow, and the refusal landed on the last screen with nothing to act on.

export const ADDRESS_FIELD_KEYS = [
  'propertyName',
  'propertyNumber',
  'street',
  'unit',
  'neighbourhood',
  'city',
  'state',
  'postcode',
] as const;
export type AddressFieldKey = (typeof ADDRESS_FIELD_KEYS)[number];
export type AddressFieldMode = 'off' | 'optional' | 'required';

const MODES: readonly string[] = ['off', 'optional', 'required'];
function isAddressFieldMode(value: unknown): value is AddressFieldMode {
  return typeof value === 'string' && MODES.includes(value);
}

export function addressFieldModes(
  config: AddressCollectionConfig | undefined | null,
): Record<AddressFieldKey, AddressFieldMode> {
  const group = config?.propertyFields ?? 'optional';
  const modes = {} as Record<AddressFieldKey, AddressFieldMode>;
  for (const key of ADDRESS_FIELD_KEYS) {
    const fallback: AddressFieldMode =
      group === 'off' ? 'off' : group === 'required' && key === 'propertyNumber' ? 'required' : 'optional';
    // An override outside the vocabulary falls back rather than being taken
    // literally: the server validates writes, the client validates reads.
    const override = config?.fields?.[key];
    modes[key] = isAddressFieldMode(override) ? override : fallback;
  }
  return modes;
}

/** Which map-prefill part fills each field while untouched (the sheet's own
 *  `shown` rule). Property name/number and unit have no prefill — the
 *  applicant alone can know them. */
const PART_OF: Partial<Record<AddressFieldKey, 'street' | 'area' | 'city' | 'state' | 'postcode'>> = {
  street: 'street',
  neighbourhood: 'area',
  city: 'city',
  state: 'state',
  postcode: 'postcode',
};

/** The value the sheet DISPLAYS for a field: typed wins (a cleared field
 *  stays cleared), else the map's prefill. */
export function displayedAddressValue(key: AddressFieldKey, address: AddressState): string {
  const typed = (address[key] as string | undefined)?.trim();
  if (typed !== undefined) return typed;
  const part = PART_OF[key];
  return (part ? address.parts?.[part] : null)?.trim() ?? '';
}

/** Required fields whose DISPLAYED value is blank — what holds Continue. */
export function missingRequiredAddressFields(
  config: AddressCollectionConfig | undefined | null,
  address: AddressState | null | undefined,
): AddressFieldKey[] {
  if (!address) return [];
  const modes = addressFieldModes(config);
  return ADDRESS_FIELD_KEYS.filter(
    (key) => modes[key] === 'required' && displayedAddressValue(key, address) === '',
  );
}

/** Each field's name inside a sentence (lower case in English), by key. */
const FIELD_NAME_KEYS: Record<AddressFieldKey, string> = {
  propertyName: 'address.fieldName.propertyName',
  propertyNumber: 'address.fieldName.propertyNumber',
  street: 'address.fieldName.street',
  unit: 'address.fieldName.unit',
  neighbourhood: 'address.fieldName.neighbourhood',
  city: 'address.fieldName.city',
  state: 'address.fieldName.state',
  postcode: 'address.fieldName.postcode',
};

/** The nudge under Continue when required fields are still blank. */
export function missingFieldsNudge(missing: AddressFieldKey[], t: TextFn = defaultText): string {
  return t('address.missingFields', { fields: missing.map((k) => t(FIELD_NAME_KEYS[k])).join(', ') });
}

/**
 * The map-prefill values a REQUIRED field rides to the server when the
 * applicant left it untouched: they saw it filled and confirmed it by
 * continuing, so the wire must carry it — the server 422s a required field
 * that never arrives. Typed values are absent here on purpose (the normal
 * assembly already sends them), so spreading this LAST overrides nothing.
 */
export function requiredPrefillSubmission(
  config: AddressCollectionConfig | undefined | null,
  address: AddressState,
): Partial<Record<AddressFieldKey, string>> {
  const modes = addressFieldModes(config);
  const out: Partial<Record<AddressFieldKey, string>> = {};
  for (const key of ADDRESS_FIELD_KEYS) {
    if (modes[key] !== 'required') continue;
    const typed = (address[key] as string | undefined)?.trim();
    if (typed) continue;
    const displayed = displayedAddressValue(key, address);
    if (displayed) out[key] = displayed;
  }
  return out;
}
