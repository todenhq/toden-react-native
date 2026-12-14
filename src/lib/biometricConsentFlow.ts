// ─── Biometric consent: the two calls and what each outcome means ────────────
//
// Kept out of the gate (screens/BiometricConsentGate.tsx) so every outcome is
// tested without React:
//
// - the check: show the screen ONLY on `show: true`. Anything else (an answer
//   that is not one, offline, a 5xx, a timeout, a 404 from an older server)
//   asks nothing and the flow carries on, as the selfie check does. A declined
//   session ends the flow on its own screen.
// - the agreement: only a success lets the flow continue to the camera. A
//   failure keeps the screen with a retryable error; a declined session ends
//   the flow.
//
// Agreement is remembered in memory for the flow (per flow object, per
// session), so the screen never comes back in that flow even if the server
// were not asked again. Mirrors the web SDK's `lib/biometric-consent-flow.ts`
// and the Flutter SDK's `config/biometric_consent_flow.dart`.

import {
  BIOMETRIC_CONSENT_CHECK_TIMEOUT_MS,
  readBiometricConsentCheck,
  type BiometricConsentAgreeRequest,
  type BiometricConsentCheck,
  type BiometricConsentCheckRequest,
} from './biometricConsent';
import { declinedRefusalOf } from './session-declined';

type Refusal = { message: string | null; reasonCode: string | null };

export type ConsentCheckOutcome = { kind: 'ask'; check: BiometricConsentCheck } | { kind: 'skip' } | { kind: 'declined' };

export type ConsentAgreeOutcome = 'given' | 'failed' | 'declined';

export interface ConsentCheckDeps {
  check: (body: BiometricConsentCheckRequest, signal: AbortSignal) => Promise<unknown>;
  markDeclined: (refusal: Refusal) => void;
  timeoutMs?: number;
}

/** Ask the server whether this session must show the consent screen. Never throws. */
export async function checkBiometricConsent(
  body: BiometricConsentCheckRequest,
  deps: ConsentCheckDeps,
): Promise<ConsentCheckOutcome> {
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
    if (raw === 'timeout') return { kind: 'skip' };
    const check = readBiometricConsentCheck(raw);
    return check?.show === true ? { kind: 'ask', check } : { kind: 'skip' };
  } catch (err) {
    const declined = declinedRefusalOf(err);
    if (declined) {
      deps.markDeclined(declined);
      return { kind: 'declined' };
    }
    return { kind: 'skip' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface ConsentAgreeDeps {
  agree: (body: BiometricConsentAgreeRequest) => Promise<unknown>;
  markDeclined: (refusal: Refusal) => void;
}

/** Record the person's agreement. Only 'given' lets the flow go on to the camera. */
export async function agreeToBiometricConsent(
  body: BiometricConsentAgreeRequest,
  deps: ConsentAgreeDeps,
): Promise<ConsentAgreeOutcome> {
  try {
    await deps.agree(body);
    return 'given';
  } catch (err) {
    const declined = declinedRefusalOf(err);
    if (declined) {
      deps.markDeclined(declined);
      return 'declined';
    }
    return 'failed';
  }
}

// ── Agreement, remembered for the flow ───────────────────────────────────────

const agreed = new WeakMap<object, Set<string>>();

/** Whether the person already agreed in this flow (for this session). */
export function hasAgreedInFlow(flow: object, sessionId: string | null | undefined): boolean {
  return agreed.get(flow)?.has(sessionId ?? '') === true;
}

/** Remember the agreement for the rest of the flow. */
export function rememberAgreedInFlow(flow: object, sessionId: string | null | undefined): void {
  const sessions = agreed.get(flow) ?? new Set<string>();
  sessions.add(sessionId ?? '');
  agreed.set(flow, sessions);
}
