import { collectFingerprint, type ClientFingerprint } from '../fingerprint';
import { deviceIntelEnabled, type DeviceIntelGate } from './submission';

// The fingerprint /session/start carries (2026-12-18). Until then the device
// went up only with the submission, so a session declined before it submits
// (the liveness limit, a used-up code) had a Device & Network Intelligence
// report with the network and nothing of the phone. The quick parts ride the
// session start now: the install id, the model, the OS, the clock's time zone,
// the screen and the languages. Never the attestation (bound to a single-use
// challenge the submission spends) and never the integrity heuristics (up to
// about 1.5 s the mount would wait on): both still go with the submission.

/** The quick fingerprint, or undefined when Device Intelligence is off or it could not be read. Never throws. */
export async function sessionStartFingerprint(
  config: DeviceIntelGate,
  collect: typeof collectFingerprint = collectFingerprint,
): Promise<ClientFingerprint | undefined> {
  if (!deviceIntelEnabled(config)) return undefined;
  return collect({ integrity: false }).catch(() => undefined);
}
