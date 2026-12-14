// ─── Silent capture and biometric consent ────────────────────────────────────
//
// A silent front-camera frame (lib/silentCapture.ts) is a face capture, taken
// on the document review, which comes before the consent step
// (screens/BiometricConsentGate.tsx). So before the frame is taken the SDK asks
// the same question the gate asks, and takes it only when the answer allows:
//
// - the server answered and does not ask for consent (the feature is off, no
//   trigger applied, or consent was already given): take it, as before;
// - an older server that has no consent check (404): take it, as before;
// - the server asks for consent that has not been given yet, or gave no
//   answer (offline, a 5xx, a timeout, a declined session): skip the frame.
//   The person is asked at the consent step, before the selfie.
//
// Consent given earlier in this flow allows it without asking. Mirrors the web
// SDK's `lib/silent-capture-consent.ts` and the Flutter SDK's
// `config/silent_capture_consent.dart`.

import { BIOMETRIC_CONSENT_CHECK_TIMEOUT_MS, readBiometricConsentCheck, type BiometricConsentCheckRequest } from './biometricConsent';

export interface SilentConsentDeps {
  check: (body: BiometricConsentCheckRequest, signal: AbortSignal) => Promise<unknown>;
  /** Consent the person already gave in this flow. */
  agreedInFlow: boolean;
  timeoutMs?: number;
}

/** PURE. A refusal that only means the server has no consent check at all. */
export function isMissingConsentRoute(err: unknown): boolean {
  const status = (err as { statusCode?: unknown } | null)?.statusCode;
  return status === 404;
}

/** Whether a silent frame may be taken now. Never throws. */
export async function consentAllowsSilentCapture(
  body: BiometricConsentCheckRequest,
  deps: SilentConsentDeps,
): Promise<boolean> {
  if (deps.agreedInFlow) return true;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve('timeout');
    }, deps.timeoutMs ?? BIOMETRIC_CONSENT_CHECK_TIMEOUT_MS);
  });
  try {
    const raw = await Promise.race([deps.check(body, controller.signal), timeout]);
    if (raw === 'timeout') return false;
    const answer = readBiometricConsentCheck(raw);
    return answer !== null && answer.show !== true;
  } catch (err) {
    return isMissingConsentRoute(err);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
