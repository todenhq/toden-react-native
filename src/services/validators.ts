import type { IdType, SupportedCountry } from '../types/config';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

// Per-ID-type format validation — identical rules to the web SDK's
// `utils/validators.ts` and the Flutter SDK's `validators.dart`.

export interface ValidationResult {
  valid: boolean;
  message?: string;
}

const DIGITS_ONLY = /^\d+$/;

/** The ID's name in a message, by its text key. */
const LABELS = {
  bvn: 'idNumber.label.bvn',
  nin: 'idNumber.label.nin',
  passport: 'idNumber.label.passport',
  driversLicense: 'idNumber.label.driversLicense',
  pvc: 'idNumber.label.pvc',
  ghanaCard: 'idNumber.label.ghanaCard',
  votersCard: 'idNumber.label.votersCard',
  ssnit: 'idNumber.label.ssnit',
  nationalId: 'idNumber.label.nationalId',
} as const;

type Label = keyof typeof LABELS;

function digitsExact(value: string, count: number, label: Label, t: TextFn): ValidationResult {
  if (!DIGITS_ONLY.test(value)) {
    return { valid: false, message: t('idNumber.error.digitsOnly', { label: t(LABELS[label]) }) };
  }
  if (value.length !== count) {
    return { valid: false, message: t('idNumber.error.exactDigits', { label: t(LABELS[label]), count }) };
  }
  return { valid: true };
}

/** `example` is a made-up number in the ID's shape, shown as is. */
function matchesPattern(value: string, pattern: RegExp, label: Label, example: string, t: TextFn): ValidationResult {
  if (!pattern.test(value)) {
    return { valid: false, message: t('idNumber.error.format', { label: t(LABELS[label]), example }) };
  }
  return { valid: true };
}

// A Nigerian mobile number, typed as 0803…, +234 803… or 803…. The server
// brings it to the 11-digit local form (kyc-core lib/id-number-format/rules.ts);
// this accepts exactly what that rule accepts.
export function normaliseNgPhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (/^234[789]\d{9}$/.test(digits)) return `0${digits.slice(3)}`;
  if (/^[789]\d{9}$/.test(digits)) return `0${digits}`;
  return digits;
}

function ngPhone(value: string, t: TextFn): ValidationResult {
  if (/[A-Za-z]/.test(value)) return { valid: false, message: t('idNumber.error.phoneDigitsOnly') };
  return /^0[789]\d{9}$/.test(normaliseNgPhone(value))
    ? { valid: true }
    : { valid: false, message: t('idNumber.error.ngPhone') };
}

/** The ID types looked up by a phone number, which take the phone keypad. */
export function isPhoneIdType(idType: string | null | undefined): boolean {
  return idType === 'phone-number' || idType === 'nin-phone';
}

// ---------------------------------------------------------------------------
// Per-ID-type validators (country-prefixed where a key is shared across countries)
// ---------------------------------------------------------------------------

const validators: Record<string, (value: string, t: TextFn) => ValidationResult> = {
  // Nigeria
  bvn: (v, t) => digitsExact(v, 11, 'bvn', t),
  'bvn-premium': (v, t) => digitsExact(v, 11, 'bvn', t),
  // Tax ID lookups are keyed off the person's NIN — the typed number is a NIN.
  'tax-id': (v, t) => digitsExact(v, 11, 'nin', t),
  nin: (v, t) => digitsExact(v, 11, 'nin', t),
  'phone-number': ngPhone,
  'nin-phone': ngPhone,
  vnin: (v, t) => {
    if (v.length !== 16) {
      return { valid: false, message: t('idNumber.error.vninLength') };
    }
    return { valid: true };
  },
  'ng-passport': (v, t) => matchesPattern(v, /^[A-Z]\d{8}$/, 'passport', 'A12345678', t),
  'ng-drivers-license': (v, t) => matchesPattern(v, /^[A-Z]{3}\d{5,12}$/, 'driversLicense', 'ABC12345', t),
  pvc: (v, t) => digitsExact(v, 19, 'pvc', t),

  // Ghana
  'ghana-card': (v, t) => matchesPattern(v, /^GHA-\d{9}-\d$/, 'ghanaCard', 'GHA-123456789-0', t),
  'gh-voters': (v, t) => digitsExact(v, 10, 'votersCard', t),
  ssnit: (v, t) => digitsExact(v, 13, 'ssnit', t),
  'gh-passport': (v, t) => matchesPattern(v, /^[A-Z]\d{7}$/, 'passport', 'A1234567', t),

  // Kenya
  'ke-national-id': (v, t) => digitsExact(v, 8, 'nationalId', t),

  // South Africa
  'za-national-id': (v, t) => digitsExact(v, 13, 'nationalId', t),
};

function resolveKey(country: SupportedCountry, idType: IdType): string {
  // Some ID types share a name across countries (passport, drivers-license,
  // national-id, voters). Prefix those with the country code so they map to the
  // country-specific validator.
  const needsPrefix: Record<string, Set<string>> = {
    passport: new Set(['NG', 'GH']),
    'drivers-license': new Set(['NG']),
    'national-id': new Set(['KE', 'ZA']),
    voters: new Set(['GH']),
  };

  const prefixSet = needsPrefix[idType];
  if (prefixSet?.has(country)) {
    return `${country.toLowerCase()}-${idType}`;
  }
  return idType;
}

export function validateIdNumber(
  country: SupportedCountry,
  idType: IdType,
  value: string,
  t: TextFn = defaultText,
): ValidationResult {
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: false, message: t('idNumber.error.required') };
  }
  const validator = validators[resolveKey(country, idType)];
  if (!validator) {
    // No specific validator — accept non-empty input.
    return { valid: true };
  }
  return validator(trimmed, t);
}

/** Masks an ID number for display — never log the raw value. */
export function maskIdNumber(idNumber: string): string {
  if (idNumber.length <= 7) return idNumber;
  const first4 = idNumber.slice(0, 4);
  const last3 = idNumber.slice(-3);
  const masked = '*'.repeat(idNumber.length - 7);
  return `${first4}${masked}${last3}`;
}
