import type { HybridObject } from 'react-native-nitro-modules';

// ---------------------------------------------------------------------------
// Nitro spec for the Device Intelligence signals only native code can answer:
// an id that survives a reinstall, root / jailbreak / hook heuristics, and the
// platform's own attestation (App Attest on iOS, Play Integrity on Android).
//
// The wire contract is kyc-core's docs/DEVICE_INTEL_WIRE.md. Everything here
// COLLECTS; the server judges. Every call is best-effort at the call site
// (src/services/device-intel/), which treats any throw as "signal absent".
//
// Platform-specific methods exist on both sides because a Nitro spec is one
// interface: the other platform's implementation rejects / returns its empty
// value, and the TypeScript side never calls it there anyway.
//
// Bytes cross the bridge as base64, as in MyazaEmrtd. "Nothing" is an EMPTY
// STRING rather than a nullable, for the same reason MyazaEmrtd.decodeImage
// gives: a nullable string is a variant type both native sides must unwrap.
// ---------------------------------------------------------------------------

/** A freshly generated, attested App Attest key. Both fields base64. */
export interface AppAttestKey {
  keyId: string;
  attestation: string;
}

/**
 * The network the device is on, as the device itself reports it: what a VPN
 * does not hide from the phone it runs on. Client-reported and soft, like the
 * integrity heuristics.
 */
export interface NetworkSignals {
  /** 'active' when a VPN interface is up, 'inactive' when none is, 'unknown' when it could not be read. */
  vpn: string;
  /** The SIM card's country, ISO-2 (Android only; iOS no longer tells apps). Empty when unknown. */
  simCountry: string;
  /** The country of the mobile network the phone is registered on, ISO-2 (Android only). Empty when unknown. */
  carrierCountry: string;
  /**
   * The country chosen in the phone's Region setting, ISO-2 (iOS only: Settings,
   * General, Language & Region, Region; Android has no region apart from the
   * language). Empty when unknown.
   */
  regionCountry: string;
}

export interface MyazaDeviceIntel extends HybridObject<{ ios: 'swift'; android: 'kotlin' }> {
  /**
   * Whether a VPN is up, the SIM's and mobile network's countries, and the
   * Region setting's country. Cheap
   * and synchronous; never prompts and needs no permission the SDK does not
   * already have (see AndroidNetworkSignals.kt for Android's fallback).
   */
  networkSignals(): NetworkSignals;

  /**
   * An id that survives an uninstall + reinstall. iOS: a random UUID kept in
   * the Keychain (service `co.myazahq.kyc`, account `device-stable-id`,
   * this-device-only, never synced), created on first call. Android:
   * `Settings.Secure.ANDROID_ID`. Empty when it cannot be read.
   */
  stableId(): string;

  /**
   * Whether the host app declared the microphone: the usage string on iOS, the
   * manifest permission on Android. Asked before requesting it, because iOS
   * kills an app that requests the microphone without the usage string and
   * JavaScript cannot catch that. Never prompts.
   */
  declaresMicrophone(): boolean;

  /**
   * The root / jailbreak / instrumentation heuristics that FIRED, as contract
   * tokens (su_binary, magisk, …, frida, debugger). Async because a couple of
   * them touch the filesystem or a local socket. Never prompts, never needs a
   * permission. Rejects only if the checks could not run at all.
   */
  integritySignals(): Promise<string[]>;

  // ── iOS: App Attest ──────────────────────────────────────────────────────

  /** `DCAppAttestService.shared.isSupported`. Always false on Android. */
  appAttestSupported(): boolean;

  /** The keyId kept in the Keychain (account `app-attest-key-id`), or ''. */
  appAttestKeyId(): string;

  /**
   * Generate a NEW key, attest it against SHA256(challenge), and only then
   * store its keyId. A key can be attested once, so re-attesting always means
   * a new key; the old id is replaced only when the new one is proven.
   */
  appAttestAttestNewKey(challengeBase64: string): Promise<AppAttestKey>;

  /** `generateAssertion(keyId, SHA256(challenge))`, base64. */
  appAttestAssert(keyId: string, challengeBase64: string): Promise<string>;

  // ── Android: Play Integrity (Standard API) ───────────────────────────────

  /**
   * Prepare a token provider once per process for this cloud project, then
   * request a token with requestHash = lowercase hex SHA-256 of the challenge
   * bytes. Rejects on iOS.
   */
  playIntegrityToken(cloudProjectNumber: string, challengeBase64: string): Promise<string>;

  /**
   * Start preparing the token provider for this cloud project in the
   * background, so it is ready by submit (a first prepare takes seconds).
   * Fire and forget: never throws, never blocks. A no-op on iOS.
   */
  playIntegrityWarm(cloudProjectNumber: string): void;

  // ── Presence device key (user token design rev 4, section 14) ────────────

  /**
   * A new non-exportable P-256 key under `alias`: the Secure Enclave on iOS,
   * the Android Keystore (StrongBox when the phone has it, else the TEE). No
   * biometry, user presence or unlocked-device requirement, so background code
   * can sign while the phone is locked after its first unlock. The public key
   * as base64 DER SubjectPublicKeyInfo, or '' when the phone has no such key
   * (a simulator, Android below 6).
   */
  presenceKeyCreate(alias: string): string;

  /** ECDSA-SHA256 over the UTF-8 bytes of `text`, base64 DER; '' when the key is gone or locked. */
  presenceKeySign(alias: string, text: string): string;

  /** Deletes the key. A missing key is not an error. */
  presenceKeyDelete(alias: string): void;

  /** Where the key lives: 'secure_enclave', 'strongbox' or 'tee'; '' when there is no key. */
  presenceKeyStorage(alias: string): string;
}
