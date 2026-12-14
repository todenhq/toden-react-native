// ─── Biometric consent: the contract and the words ───────────────────────────
//
// Some places require a person's consent before face data is collected. The
// server decides whether a session must ask; the SDK asks it once, before the
// flow's first face capture (the liveness or selfie step), and shows one
// screen when it says so: the consent text over "Agree and continue", with a
// link to the biometric data policy when the server gives one. No checkbox and
// no decline button: the flow's own close is the way out. Agreement is final
// for the flow.
//
//   POST /biometric-consent/check  { sessionId?, step, document? }
//     → { show, status, trigger, policyUrl, retentionMonths }
//   POST /biometric-consent/agree  { sessionId?, textVersion, text, locale, step }
//     → { status: 'given', givenAt }
//
// Pure: the shapes, the reading of an answer and the words. The calls and their
// outcomes are lib/biometricConsentFlow.ts. MIRRORS the web SDK's
// `lib/biometric-consent.ts` and the Flutter SDK's
// `config/biometric_consent.dart`: the same version, keys and wording.

import type { TextFn } from '../i18n/types';

/** Which wording the person agreed to. Change it whenever the English changes. */
export const BIOMETRIC_CONSENT_TEXT_VERSION = '2026-12-11';

/** How long face data is kept when the server does not say. */
export const DEFAULT_RETENTION_MONTHS = 36;

/** How long the check may take before the flow goes on without it. */
export const BIOMETRIC_CONSENT_CHECK_TIMEOUT_MS = 8000;

/** The server's limits on what /agree accepts. */
export const CONSENT_TEXT_MAX = 4000;
export const CONSENT_LOCALE_MAX = 16;

export type BiometricConsentStep = 'selfie' | 'liveness';

export type BiometricConsentStatus = 'not_required' | 'pending' | 'given' | 'declined';

/** The ID already captured, so the server can tell where the person is from. */
export interface BiometricConsentDocument {
  country?: string;
  idType?: string;
  /** The back side's upload when there is one, else the front's. */
  mediaId?: string;
}

export interface BiometricConsentCheckRequest {
  sessionId?: string;
  step: BiometricConsentStep;
  document?: BiometricConsentDocument;
}

export interface BiometricConsentCheck {
  show: boolean;
  status: BiometricConsentStatus | null;
  trigger: string | null;
  policyUrl: string | null;
  retentionMonths: number | null;
}

export interface BiometricConsentAgreeRequest {
  sessionId?: string;
  textVersion: string;
  text: string;
  locale: string;
  step: BiometricConsentStep;
}

/** The screen's text keys (i18n/fixed/biometricConsent.ts). */
export const BIOMETRIC_CONSENT_KEYS = {
  title: 'biometricConsent.title',
  paragraphs: [
    'biometricConsent.body.collect',
    'biometricConsent.body.purpose',
    'biometricConsent.body.sharing',
    'biometricConsent.body.retention',
  ],
  policyLink: 'biometricConsent.policyLink',
  agree: 'biometricConsent.agreeButton',
  error: 'general.error.unknown',
} as const;

const STATUSES: ReadonlySet<string> = new Set(['not_required', 'pending', 'given', 'declined']);

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** Only a web address opens; anything else is no link at all. */
function webUrl(value: unknown): string | null {
  const url = text(value);
  return url && /^https?:\/\//i.test(url) ? url : null;
}

/** PURE. The check's answer read defensively; null when it is not one. */
export function readBiometricConsentCheck(raw: unknown): BiometricConsentCheck | null {
  if (raw === null || typeof raw !== 'object') return null;
  const body = raw as Record<string, unknown>;
  if (typeof body.show !== 'boolean') return null;
  const status = typeof body.status === 'string' && STATUSES.has(body.status) ? (body.status as BiometricConsentStatus) : null;
  const months = typeof body.retentionMonths === 'number' && Number.isFinite(body.retentionMonths) ? body.retentionMonths : null;
  return {
    show: body.show,
    status,
    trigger: text(body.trigger),
    policyUrl: webUrl(body.policyUrl),
    retentionMonths: months,
  };
}

/** PURE. The months the text names: the server's whole positive number, else the default. */
export function retentionMonthsOf(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : DEFAULT_RETENTION_MONTHS;
}

export interface BiometricConsentCopy {
  title: string;
  paragraphs: string[];
  policyLink: string;
  agree: string;
  /** What is sent to /agree: the title and the paragraphs, as shown. */
  text: string;
}

/** PURE. The screen's words in the flow's language, with the months filled in. */
export function biometricConsentCopy(t: TextFn, retentionMonths: number | null | undefined): BiometricConsentCopy {
  const months = retentionMonthsOf(retentionMonths);
  const title = t(BIOMETRIC_CONSENT_KEYS.title);
  const paragraphs = BIOMETRIC_CONSENT_KEYS.paragraphs.map((key) => t(key, { months }));
  return {
    title,
    paragraphs,
    policyLink: t(BIOMETRIC_CONSENT_KEYS.policyLink),
    agree: t(BIOMETRIC_CONSENT_KEYS.agree),
    text: [title, ...paragraphs].join('\n\n').slice(0, CONSENT_TEXT_MAX),
  };
}

/**
 * PURE. The language the text was SHOWN in: the flow's language, unless no
 * translation of these words exists yet and the person read them in English.
 */
export function consentLocale(flowLanguage: string, shown: BiometricConsentCopy, english: BiometricConsentCopy): string {
  const inEnglish = shown.text === english.text;
  const code = inEnglish && !/^en\b/i.test(flowLanguage) ? 'en' : flowLanguage || 'en';
  return code.slice(0, CONSENT_LOCALE_MAX);
}

/** PURE. The step the face is captured on: a selfie when the liveness check is off. */
export function biometricConsentStepOf(config: { enableLiveness?: boolean }): BiometricConsentStep {
  return config.enableLiveness === false ? 'selfie' : 'liveness';
}

/** PURE. The ID captured before the face, when there is one: the back's upload first. */
export function consentDocumentOf(input: {
  country?: string | null;
  idType?: string | null;
  front?: string | null;
  back?: string | null;
}): BiometricConsentDocument | undefined {
  const country = text(input.country)?.toUpperCase();
  const idType = text(input.idType) ?? undefined;
  const mediaId = text(input.back) ?? text(input.front) ?? undefined;
  const document: BiometricConsentDocument = {
    ...(country && /^[A-Z]{2}$/.test(country) ? { country } : {}),
    ...(idType ? { idType } : {}),
    ...(mediaId ? { mediaId } : {}),
  };
  return Object.keys(document).length > 0 ? document : undefined;
}
