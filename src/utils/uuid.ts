// Best-effort UUID/request-id generator. The id is an idempotency key and a
// correlation id, not a secret, but it should still not be guessable, so the
// source order is (round 5 decision 6, M5-SEC5-04):
//   1. `expo-crypto`'s native randomUUID, when its native half is in the build;
//   2. `globalThis.crypto.getRandomValues`, when the runtime or a polyfill
//      provides it (a bare RN app needs expo-crypto or
//      react-native-get-random-values);
//   3. a Math.random() v4, only when neither exists.

import { nativeModulePresent } from '../lib/native-module-present';

interface ExpoCryptoModule {
  randomUUID?: () => string;
}

export interface UuidSources {
  /** `expo-crypto`'s randomUUID, or null when the module is not in this build. */
  expo: (() => string) | null;
  getRandomValues: ((bytes: Uint8Array) => Uint8Array) | null;
  random: () => number;
}

const hex = (n: number): string => n.toString(16).padStart(2, '0');

function v4FromBytes(b: Uint8Array): string {
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = Array.from(b, hex).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** A v4 UUID from the first source that works. */
export function uuidFrom(sources: UuidSources): string {
  try {
    const id = sources.expo?.();
    if (typeof id === 'string' && id !== '') return id;
  } catch {
    /* expo-crypto not installed or its native half missing: fall through */
  }
  try {
    if (sources.getRandomValues) return v4FromBytes(sources.getRandomValues(new Uint8Array(16)));
  } catch {
    /* no entropy source: fall through */
  }
  return v4FromBytes(Uint8Array.from({ length: 16 }, () => (sources.random() * 256) | 0));
}

function expoRandomUuid(): (() => string) | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const crypto = nativeModulePresent('ExpoCrypto') ? (require('expo-crypto') as ExpoCryptoModule) : null;
    return crypto?.randomUUID ? () => crypto.randomUUID!() : null;
  } catch {
    return null;
  }
}

function globalGetRandomValues(): UuidSources['getRandomValues'] {
  const crypto = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  return typeof crypto?.getRandomValues === 'function' ? (bytes) => crypto.getRandomValues!(bytes) : null;
}

export function uuid(): string {
  return uuidFrom({ expo: expoRandomUuid(), getRandomValues: globalGetRandomValues(), random: Math.random });
}

/** Prefixed request id sent as `metadata.requestId` on every verify. */
export function generateRequestId(): string {
  return `kyc_${uuid()}`;
}
