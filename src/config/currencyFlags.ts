// ---------------------------------------------------------------------------
// Currency → flag country
//
// ISO 4217 currency codes are built from the ISO 3166 country code plus a
// letter for the currency itself (NG + N = NGN, US + D = USD), so the first two
// characters give the right flag for almost every real currency.
//
// Two exceptions matter and are handled explicitly:
//   • EUR — no country prefix; use the EU flag.
//   • X-prefixed codes — supranational/commodity (XOF, XAF, XCD, XAU…). These
//     have no single country, so they get NO flag rather than a wrong one
//     (XO isn't a country; rendering something arbitrary is worse than blank).
//
// Ported from the Flutter SDK's `config/currency_flags.dart` — keep the two in
// step, since a currency that flags differently per platform is a visible bug.
// ---------------------------------------------------------------------------

import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

const EXPLICIT: Record<string, string> = {
  EUR: 'EU',
};

/**
 * ISO-3166 alpha-2 code whose flag represents `currency`, or null when no
 * single country does.
 */
export function currencyFlagCountry(currency: string): string | null {
  const code = currency.trim().toUpperCase();
  if (code.length < 3) return null;

  const explicit = EXPLICIT[code];
  if (explicit) return explicit;

  // Supranational / metal codes carry no country.
  if (code.startsWith('X')) return null;

  return code.slice(0, 2);
}

// ---------------------------------------------------------------------------
// Currency → full name
//
// The picker shows the name beside the code, because "GHS" and "GMD" are one
// letter apart and mean different money. Covers Myaza's operating region in
// full plus the majors and the currencies a workflow is realistically offered;
// an unlisted code falls back to the code alone rather than a guess.
//
// Keep in step with the Flutter SDK's `config/currency_flags.dart`.
// ---------------------------------------------------------------------------

const CURRENCY_NAME_KEYS: Record<string, string> = {
  // Africa
  NGN: 'currency.name.NGN',
  GHS: 'currency.name.GHS',
  KES: 'currency.name.KES',
  ZAR: 'currency.name.ZAR',
  XOF: 'currency.name.XOF',
  XAF: 'currency.name.XAF',
  EGP: 'currency.name.EGP',
  MAD: 'currency.name.MAD',
  TND: 'currency.name.TND',
  DZD: 'currency.name.DZD',
  ETB: 'currency.name.ETB',
  UGX: 'currency.name.UGX',
  TZS: 'currency.name.TZS',
  RWF: 'currency.name.RWF',
  ZMW: 'currency.name.ZMW',
  BWP: 'currency.name.BWP',
  NAD: 'currency.name.NAD',
  MUR: 'currency.name.MUR',
  MWK: 'currency.name.MWK',
  MZN: 'currency.name.MZN',
  AOA: 'currency.name.AOA',
  SLL: 'currency.name.SLL',
  SLE: 'currency.name.SLE',
  LRD: 'currency.name.LRD',
  GMD: 'currency.name.GMD',
  GNF: 'currency.name.GNF',
  CDF: 'currency.name.CDF',
  BIF: 'currency.name.BIF',
  SOS: 'currency.name.SOS',
  SDG: 'currency.name.SDG',
  LYD: 'currency.name.LYD',
  ZWL: 'currency.name.ZWL',
  SZL: 'currency.name.SZL',
  LSL: 'currency.name.LSL',
  CVE: 'currency.name.CVE',
  STN: 'currency.name.STN',
  SCR: 'currency.name.SCR',
  DJF: 'currency.name.DJF',
  ERN: 'currency.name.ERN',
  MGA: 'currency.name.MGA',
  MRU: 'currency.name.MRU',
  KMF: 'currency.name.KMF',
  SSP: 'currency.name.SSP',

  // Majors / widely held
  USD: 'currency.name.USD',
  EUR: 'currency.name.EUR',
  GBP: 'currency.name.GBP',
  CAD: 'currency.name.CAD',
  AUD: 'currency.name.AUD',
  NZD: 'currency.name.NZD',
  CHF: 'currency.name.CHF',
  JPY: 'currency.name.JPY',
  CNY: 'currency.name.CNY',
  HKD: 'currency.name.HKD',
  SGD: 'currency.name.SGD',
  INR: 'currency.name.INR',
  AED: 'currency.name.AED',
  SAR: 'currency.name.SAR',
  QAR: 'currency.name.QAR',
  KWD: 'currency.name.KWD',
  TRY: 'currency.name.TRY',
  ILS: 'currency.name.ILS',
  SEK: 'currency.name.SEK',
  NOK: 'currency.name.NOK',
  DKK: 'currency.name.DKK',
  PLN: 'currency.name.PLN',
  CZK: 'currency.name.CZK',
  RON: 'currency.name.RON',
  BRL: 'currency.name.BRL',
  MXN: 'currency.name.MXN',
  ARS: 'currency.name.ARS',
  CLP: 'currency.name.CLP',
  COP: 'currency.name.COP',
  ZMK: 'currency.name.ZMK',
  PKR: 'currency.name.PKR',
  BDT: 'currency.name.BDT',
  LKR: 'currency.name.LKR',
  PHP: 'currency.name.PHP',
  THB: 'currency.name.THB',
  MYR: 'currency.name.MYR',
  IDR: 'currency.name.IDR',
  VND: 'currency.name.VND',
  KRW: 'currency.name.KRW',
};

/**
 * Full name for a currency code in the flow's language (`t`; English when left
 * out), or null when we don't have one — callers show the bare code rather
 * than inventing a name. The English names are in i18n/fixed/flow.ts.
 */
export function currencyName(currency: string, t: TextFn = defaultText): string | null {
  const key = CURRENCY_NAME_KEYS[currency.trim().toUpperCase()];
  return key ? t(key) : null;
}
