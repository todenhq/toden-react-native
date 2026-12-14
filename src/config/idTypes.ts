import type { IdTypeDefinition, IdTypesByCountry } from '../types/config';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

/**
 * Source of truth for the supported `(country, idType)` matrix — identical to
 * the web SDK's `utils/countries.ts` and the Flutter SDK's `id_types.dart`.
 * `requiresDocumentCapture: false` ⇒ number-only path (no document scan).
 */
export const ID_TYPES: IdTypesByCountry = {
  NG: [
    { key: 'bvn',             label: 'BVN',                            digits: 11,                    requiresDocumentCapture: false },
    { key: 'bvn-premium',     label: 'BVN Premium',                    digits: 11,                    requiresDocumentCapture: false },
    { key: 'tax-id',          label: 'Tax ID', inputLabel: 'NIN',      digits: 11,                    requiresDocumentCapture: false },
    { key: 'nin',             label: 'NIN',                            digits: 11,                    requiresDocumentCapture: false },
    { key: 'vnin',            label: 'Virtual NIN (vNIN)',             digits: 16,                    requiresDocumentCapture: false },
    // Both looked up by a Nigerian mobile number: the phone check, and the NIN
    // record found by the number. Two IDs, each billed on its own.
    { key: 'phone-number',    label: 'Phone Number', inputLabel: 'Phone number',                      requiresDocumentCapture: false },
    { key: 'nin-phone',       label: 'NIN (phone number)', inputLabel: 'Phone number',                requiresDocumentCapture: false },
    { key: 'nin-slip',        label: 'NIN (Slip)',                                                    requiresDocumentCapture: true, scanSides: 'front_only'     },
    { key: 'passport',        label: 'International Passport',          pattern: /^[A-Z]\d{8}$/,       requiresDocumentCapture: true, scanSides: 'front_only'     },
    { key: 'drivers-license', label: "Driver's Licence",               pattern: /^[A-Z]{3}\d{5,12}$/, requiresDocumentCapture: true, scanSides: 'front_and_back' },
    // "Voter's Card" in every SDK's list, as Flutter names it (user, 2026-12-11).
    { key: 'pvc',             label: "Voter's Card",         pattern: /^\d{19}$/,           requiresDocumentCapture: true, scanSides: 'front_and_back' },
  ],
  GH: [
    { key: 'ghana-card',      label: 'Ghana Card',                     pattern: /^GHA-\d{9}-\d$/,     requiresDocumentCapture: true, scanSides: 'front_and_back' },
    { key: 'voters',          label: "Voter's Card",                   digits: 10,                    requiresDocumentCapture: true, scanSides: 'front_and_back' },
    { key: 'drivers-license', label: "Driver's Licence",                                              requiresDocumentCapture: true, scanSides: 'front_and_back' },
    { key: 'ssnit',           label: 'SSNIT',                          digits: 13,                    requiresDocumentCapture: true, scanSides: 'front_only'     },
    { key: 'passport',        label: 'Passport',                       pattern: /^[A-Z]\d{7}$/,       requiresDocumentCapture: true, scanSides: 'front_only'     },
  ],
  KE: [
    { key: 'national-id',     label: 'National ID',                    digits: 8,                     requiresDocumentCapture: true, scanSides: 'front_and_back' },
    { key: 'passport',        label: 'Passport',                                                      requiresDocumentCapture: true, scanSides: 'front_only'     },
  ],
  ZA: [
    { key: 'national-id',     label: 'National ID',                    digits: 13,                    requiresDocumentCapture: true, scanSides: 'front_and_back' },
  ],
  CI: [
    { key: 'cni',             label: "CNI (Carte Nationale d'Identité)",                              requiresDocumentCapture: true, scanSides: 'front_and_back' },
    { key: 'residence-card',  label: 'Residence Card',                                                requiresDocumentCapture: true, scanSides: 'front_and_back' },
  ],
} as const;

const ALL_ID_TYPES = Object.values(ID_TYPES).flat();

/**
 * Returns true for IDs that skip document capture and go straight to the
 * id-input form (user types their number manually). Nigeria: BVN, NIN, vNIN.
 */
export function isNumberOnlyIdType(idType: string): boolean {
  const def = ALL_ID_TYPES.find((t) => t.key === idType);
  return def ? !def.requiresDocumentCapture : false;
}

/**
 * ID keys whose physical document carries an ICAO 9303 eMRTD chip.
 *
 * A FALLBACK only. Chip capability is catalogue-driven SERVER-side and arrives
 * per row on `/api/v1/config` as `supportsNfc`; that answer is authoritative
 * and covers documents this local list has never heard of (every country's
 * passport, for one). This list is what the flow uses before config lands.
 *
 * Matches the Flutter SDK's `IdTypeConfig.supportsNfc`.
 */
const CHIP_CAPABLE_KEYS = new Set(['passport', 'ghana-card', 'cni']);

/**
 * Whether the document behind this ID has a readable chip.
 *
 * `serverSupportsNfc` is the row from `/api/v1/config` when it has loaded —
 * pass it and it wins outright, including its `false`.
 */
export function supportsNfcChip(
  _country: string,
  idType: string,
  serverSupportsNfc?: boolean,
): boolean {
  if (serverSupportsNfc !== undefined) return serverSupportsNfc;
  return CHIP_CAPABLE_KEYS.has(idType);
}

/** Returns true when the selected ID type requires a physical document scan. */
export function requiresDocumentCapture(idType: string): boolean {
  const def = ALL_ID_TYPES.find((t) => t.key === idType);
  return def ? def.requiresDocumentCapture : true;
}

/**
 * Returns the scan-sides configuration for a document ID type. Defaults to
 * `'front_only'` when not explicitly set.
 */
export function getScanSides(idType: string): 'front_only' | 'front_and_back' {
  const def = ALL_ID_TYPES.find((t) => t.key === idType);
  return def?.scanSides ?? 'front_only';
}

/**
 * The document's name, short enough to sit in a pill beside a flag.
 *
 * The catalogue label is written for a PICKER, where "International Passport"
 * disambiguates. Beside a flag it is redundant twice over — the country is
 * already shown, and nobody is choosing anything at the camera. Keyed off the
 * ID type rather than trimmed from the string, so it holds for every country's
 * passport whatever its catalogue label says.
 */
export function shortDocumentLabel(idType: string | null, label: string, t: TextFn = defaultText): string {
  if (idType === 'passport') return t('idType.name.passport');
  // Nigeria's Permanent Voter's Card: "Checking your voter's card" (user,
  // 2026-12-11), as the Flutter SDK names it outside the picker.
  if (idType === 'pvc') return t('idType.name.votersCard');
  return documentName(label, t);
}

/**
 * The short name of the chosen ID ("Passport", "National ID Card") for the
 * texts that name it: the chip step, the check of a scan and its result
 * (user request 2026-12-08: "Checking your passport", not "your document").
 * "Document" when no ID is chosen.
 */
export function chosenDocumentName(idType: string | null, t: TextFn = defaultText): string {
  const label = idType ? Object.values(ID_TYPES).flat().find((def) => def.key === idType)?.label : undefined;
  return label ? shortDocumentLabel(idType, documentName(label, t), t) : t('idType.name.document');
}

/** The name written across the sample document in the capture guide. The step's
 *  own label when it has a real one; "Document" says nothing on a document, so
 *  that falls back to the ID's key. */
export function specimenTitle(idType: string | null, label: string, t: TextFn = defaultText): string {
  const fallback = t('idType.name.document');
  const short = shortDocumentLabel(idType, label, t);
  if (short && short !== 'Document' && short !== fallback) return short;
  return idType ? documentName(humanizeIdType(idType), t) : fallback;
}

/**
 * The keys for the document names this SDK writes itself (the table above and
 * the fallbacks), by their English wording. A server label with the same
 * wording reads through the same key; any other label is the server's own
 * name and shows as it is. Acronyms and official names (BVN, NIN, SSNIT, the
 * CNI's French name) are not translated.
 */
const DOCUMENT_NAME_KEYS: Readonly<Record<string, string>> = {
  'BVN Premium': 'idType.name.bvnPremium',
  // The full names Core's ID catalogue sends (kyc-core lib/documents/catalog-curated.ts).
  'Bank Verification Number (BVN)': 'idType.name.bankVerificationNumber',
  'National Identification Number (NIN)': 'idType.name.nationalIdentificationNumber',
  'Tax Identification Number (Tax ID)': 'idType.name.taxIdentificationNumber',
  'Voter ID (EPIC)': 'idType.name.voterIdEpic',
  'PAN (Permanent Account Number)': 'idType.name.permanentAccountNumber',
  'Tax ID': 'idType.name.taxId',
  'Virtual NIN (vNIN)': 'idType.name.vnin',
  'Phone Number': 'idType.name.phoneNumber',
  'Phone number': 'idType.input.phoneNumber',
  'NIN (phone number)': 'idType.name.ninPhone',
  'NIN (Slip)': 'idType.name.ninSlip',
  'International Passport': 'idType.name.internationalPassport',
  // Both spellings: Core sent the US one before 2026-12-09, and the name made
  // up from the `drivers-license` key has no apostrophe.
  "Driver's Licence": 'idType.name.driversLicense',
  "Driver's License": 'idType.name.driversLicense',
  'Drivers Licence': 'idType.name.driversLicense',
  'Drivers License': 'idType.name.driversLicense',
  "Permanent Voter's Card": 'idType.name.pvc',
  'Ghana Card': 'idType.name.ghanaCard',
  "Voter's Card": 'idType.name.votersCard',
  Passport: 'idType.name.passport',
  'National ID': 'idType.name.nationalId',
  'Residence Card': 'idType.name.residenceCard',
  Document: 'idType.name.document',
};

// An ID the SDK names by its acronym alone ("NIN", "BVN"): English keeps the
// acronym; another language shows the full name translated, acronym kept
// ("Numéro d'identification national (NIN)"), since a bare acronym tells a
// reader in that language nothing.
const SHORT_NAMES: Readonly<Record<string, string>> = {
  BVN: 'Bank Verification Number (BVN)',
  NIN: 'National Identification Number (NIN)',
};

/** A document's name in the flow's language, when it is one this SDK names (DOCUMENT_NAME_KEYS). */
export function documentName(label: string, t: TextFn = defaultText): string {
  const full = SHORT_NAMES[label];
  if (full) {
    const translated = t(DOCUMENT_NAME_KEYS[full]!);
    return translated === full ? label : translated;
  }
  const key = DOCUMENT_NAME_KEYS[label];
  return key ? t(key) : label;
}

/** An ID definition with its name and input label in the flow's language. */
export function translatedIdTypeDefinition(def: IdTypeDefinition, t: TextFn = defaultText): IdTypeDefinition {
  return {
    ...def,
    label: documentName(def.label, t),
    ...(def.inputLabel ? { inputLabel: documentName(def.inputLabel, t) } : {}),
  };
}

/** `drivers-license` → `Drivers License`. Last-resort label for an unknown key. */
export function humanizeIdType(key: string): string {
  return key
    .replace(/[-_]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(' ');
}

/** The server-config metadata a row carries for one (country, idType) pair. */
export interface IdTypeRowMeta {
  label?: string;
  requiresDocumentCapture?: boolean;
  scanSides?: string;
  supportsNfc?: boolean;
}

/**
 * The definition for a (country, idType) pair.
 *
 * A curated entry wins; otherwise one is SYNTHESIZED from the server row. That
 * fallback is the whole point: the curated table only covers the five gov-DB
 * countries, while Global Documents lets a workflow offer any of ~240. Without
 * it, every country outside that table renders an empty ID list — the flow
 * looks like the org has no access when it simply has no curated entry.
 *
 * Mirrors the Flutter SDK's `resolveIdTypeDefinition`.
 */
export function resolveIdTypeDefinition(
  country: string,
  key: string,
  meta: IdTypeRowMeta = {},
): IdTypeDefinition {
  // Indexed loosely on purpose: `IdTypesByCountry` is keyed by the five curated
  // countries, and the whole point here is being asked about the other ~235.
  const table = ID_TYPES as Record<string, readonly IdTypeDefinition[] | undefined>;
  const curated = (table[country.toUpperCase()] ?? []).find((t) => t.key === key);
  if (curated) return curated;

  // Default to needing a document: an unknown ID is far more likely to be a
  // physical card than a number the user can type, and asking for a photo that
  // wasn't needed is recoverable in a way that skipping capture is not.
  const needsCapture = meta.requiresDocumentCapture ?? true;
  return {
    key: key as IdTypeDefinition['key'],
    label: meta.label && meta.label.length > 0 ? meta.label : humanizeIdType(key),
    requiresDocumentCapture: needsCapture,
    ...(needsCapture
      ? { scanSides: meta.scanSides === 'front_and_back' ? 'front_and_back' : 'front_only' }
      : {}),
  } as IdTypeDefinition;
}

// Card-guide / crop aspect (width ÷ height) for the live camera. Mirrors the
// Flutter SDK's documentGuideAspect: ID-1 cards use 1.586; passports use a taller
// 1.42 so the data page's bottom MRZ band isn't cropped off; a NIN slip is
// longer (paper slips measured 2.00 to 2.32, median 2.07).
export const CARD_GUIDE_ASPECT = 85.6 / 53.98; // ISO/IEC 7810 ID-1 ≈ 1.586
export const PASSPORT_GUIDE_ASPECT = 1.42;
export const NIN_SLIP_GUIDE_ASPECT = 2.07;

export function documentGuideAspect(idType: string | null): number {
  if (idType === 'passport') return PASSPORT_GUIDE_ASPECT;
  if (idType === 'nin-slip') return NIN_SLIP_GUIDE_ASPECT;
  return CARD_GUIDE_ASPECT;
}

export const COUNTRY_LABELS: Record<string, string> = {
  NG: 'Nigeria',
  GH: 'Ghana',
  KE: 'Kenya',
  ZA: 'South Africa',
  CI: "Côte d'Ivoire",
};
