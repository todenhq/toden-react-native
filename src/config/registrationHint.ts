import { businessCountryName, type BusinessProductDef } from './business';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

// ---------------------------------------------------------------------------
// Country-aware guidance for the registration-number input.
//
// Nigeria's registry (CAC) prefixes every number by entity type — the provider
// rejects a number whose prefix is missing or separated from the digits — so
// NG gets explicit prefix guidance AND format validation. Other registries get
// a placeholder + tip only; no format is enforced outside Nigeria.
//
// Ported from the web SDK's `lib/registration-hint.ts` — keep the two in step
// (country examples/tips are registry-verified there).
// ---------------------------------------------------------------------------

export interface RegistrationHint {
  placeholder: string;
  /** Guidance rendered beneath the input (null = nothing to show). */
  tip: string | null;
  /** Format check for the typed value (null = only non-empty is required). */
  isValidFormat: ((value: string) => boolean) | null;
  /** Inline error when isValidFormat fails. */
  formatError: string | null;
}

const NG_PREFIX_RE = /^(RC|BN|IT|LP|LLP)\d+$/i;

// Countries whose English name takes a definite article ("the United States"):
// their generic tip has its own sentence, so a translation can say it its way.
const THE_COUNTRIES = new Set([
  'US', 'GB', 'AE', 'NL', 'PH', 'CZ', 'GM', 'BS', 'MV', 'CD', 'CF', 'DO', 'KM', 'MH', 'SB', 'CG',
]);

const COUNTRY_EXAMPLES: Record<string, string> = {
  // Ghana's Office of the Registrar of Companies: CS (company), BN (business
  // name), PL (public company).
  GH: 'CS043840225',
  KE: 'PVT-JZUA6Z663',
  ZA: '201133333323',
};

/** The registry tip's text key per country (the web SDK's business.registration.*). */
const COUNTRY_TIP_KEYS: Record<string, string> = {
  GH: 'business.registration.tipGhana',
  KE: 'business.registration.tipKenya',
  ZA: 'business.registration.tipSouthAfrica',
};

/** "e.g. {example}" for a placeholder written as an example; any other placeholder as it is. */
function examplePlaceholder(placeholder: string, t: TextFn): string {
  const example = /^e\.g\. (.+)$/.exec(placeholder)?.[1];
  return example ? t('business.registration.placeholderExample', { example }) : placeholder;
}

export function registrationNumberHint(
  country: string,
  productDef: BusinessProductDef,
  t: TextFn = defaultText,
  language = 'en',
): RegistrationHint {
  // TIN-keyed products keep their own placeholder/format (not a registry number).
  if (productDef.inputLabel === 'TIN') {
    return {
      placeholder: examplePlaceholder(productDef.placeholder, t),
      tip: t('business.registration.tipTin'),
      isValidFormat: null,
      formatError: null,
    };
  }

  if (country === 'NG') {
    return {
      placeholder: t('business.registration.placeholderNigeria'),
      tip: t('business.registration.tipNigeria'),
      isValidFormat: (value) => NG_PREFIX_RE.test(value.trim()),
      formatError: t('business.registration.errorNigeria'),
    };
  }

  const cc = country.toUpperCase();
  const example = COUNTRY_EXAMPLES[cc];
  const tipKey = COUNTRY_TIP_KEYS[cc];
  const name = businessCountryName(country, language);
  return {
    placeholder: example
      ? t('business.registration.placeholderExample', { example })
      : t('business.registration.placeholderGeneric'),
    tip: tipKey
      ? t(tipKey)
      : THE_COUNTRIES.has(cc)
        ? t('business.registration.tipGenericThe', { country: name })
        : t('business.registration.tipGeneric', { country: name }),
    isValidFormat: null,
    formatError: null,
  };
}
