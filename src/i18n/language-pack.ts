import { readJsonFile, writeJsonFile } from '../presence/fs';
import { voiceClipServer } from '../services/resolveUrl';
import { FALLBACK_LANGUAGE, deviceLanguageTags, resolveLanguage } from './language';

// ---------------------------------------------------------------------------
// Language packs, downloaded. Bundling all 53 languages cost about 4 MB of
// every host app, so the flow fetches only the language it is shown in, from
// the server it already talks to (Core: /api/kyc/assets/i18n/<code>.json), and
// keeps it on the device. A pack is English text to its translation plus the
// country names. Kept on disk, a pack serves the next flow at once, offline
// too, and is revalidated in the background (an ETag answers 304 when nothing
// changed). Any failure leaves the flow in English: never a broken screen.
// ---------------------------------------------------------------------------

/** English text to its translation, for one language. */
export type LanguagePack = Readonly<Record<string, string>>;

export interface DownloadedPack {
  code: string;
  version: string;
  /** English text to its translation. */
  texts: Readonly<Record<string, string>>;
  /** Country names by ISO 3166 code. */
  regions: Readonly<Record<string, string>>;
}

const PACK_TIMEOUT_MS = 8000;
const memory = new Map<string, DownloadedPack>();
const pending = new Map<string, Promise<DownloadedPack | null>>();
const listeners = new Set<() => void>();

const fileName = (code: string) => `toden-i18n-${code}.json`;
const trimSlash = (url: string) => url.replace(/\/+$/, '');

/** Where a language's pack is served. */
export function packUrl(server: string, code: string): string {
  return `${trimSlash(server)}/api/kyc/assets/i18n/${encodeURIComponent(code)}.json`;
}

function isStringMap(value: unknown): value is Record<string, string> {
  return !!value && typeof value === 'object' && !Array.isArray(value) && Object.values(value).every((v) => typeof v === 'string');
}

/** A pack read from the network or disk, or null when it is not one for this language. */
export function parsePack(raw: unknown, code: string): DownloadedPack | null {
  if (!raw || typeof raw !== 'object') return null;
  const { code: rawCode, version, texts, regions } = raw as Record<string, unknown>;
  if (rawCode !== code || typeof version !== 'string' || !isStringMap(texts)) return null;
  return { code, version, texts, regions: isStringMap(regions) ? regions : {} };
}

function remember(pack: DownloadedPack): void {
  const before = memory.get(pack.code);
  memory.set(pack.code, pack);
  if (before?.version !== pack.version) listeners.forEach((notify) => notify());
}

/** The pack held for a language (memory, else this device's disk), or null. Never fetches. */
export function heldPack(code: string): DownloadedPack | null {
  if (code === FALLBACK_LANGUAGE) return null;
  const inMemory = memory.get(code);
  if (inMemory) return inMemory;
  const onDisk = parsePack(readJsonFile(fileName(code)), code);
  if (onDisk) memory.set(code, onDisk);
  return onDisk;
}

/** A language's translations held on this device, or null (English, or not downloaded yet). */
export function languagePack(code: string): LanguagePack | null {
  return heldPack(code)?.texts ?? null;
}

/** A language's country names held on this device, or null. */
export function regionsIn(code: string): Readonly<Record<string, string>> | null {
  return heldPack(code)?.regions ?? null;
}

/** Re-render on a pack arriving or changing. Returns the unsubscribe. */
export function subscribePacks(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Fetches a language's pack (once at a time per language) and keeps it.
 * Resolves the held pack when nothing changed or the network fails, and null
 * for English or when there is none at all.
 */
export function fetchLanguagePack(server: string, code: string, timeoutMs: number = PACK_TIMEOUT_MS): Promise<DownloadedPack | null> {
  if (code === FALLBACK_LANGUAGE) return Promise.resolve(null);
  const inFlight = pending.get(code);
  if (inFlight) return inFlight;
  const held = heldPack(code);
  const run = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(packUrl(server, code), {
        signal: controller.signal,
        headers: held ? { 'If-None-Match': `"${held.version}"` } : {},
      });
      if (res.status === 304) return held;
      if (!res.ok) return held;
      const pack = parsePack(await res.json(), code);
      if (!pack) return held;
      writeJsonFile(fileName(code), pack as unknown as Record<string, unknown>);
      remember(pack);
      return pack;
    } catch {
      return held;
    } finally {
      clearTimeout(timer);
      pending.delete(code);
    }
  })();
  pending.set(code, run);
  return run;
}

/** The flow's language for a config: its `language` (`auto` reads the device's). */
export function flowLanguageCode(language: string | null | undefined): string {
  return resolveLanguage(language, deviceLanguageTags());
}

/**
 * Starts fetching the flow's language pack as soon as the flow knows its
 * language, so it is usually on the device before the first screen. Resolves
 * once it is held (or there is none), never rejects.
 */
export function preloadFlowLanguage(config: { apiKey: string; devUrl?: string; language?: string | null }): Promise<void> {
  try {
    const code = flowLanguageCode(config.language);
    if (code === FALLBACK_LANGUAGE) return Promise.resolve();
    const server = voiceClipServer(config.apiKey, config.devUrl);
    if (!server) return Promise.resolve();
    return fetchLanguagePack(server, code).then(() => undefined);
  } catch {
    return Promise.resolve();
  }
}

/** Forget every pack held in memory, for tests. */
export function resetLanguagePacksForTests(): void {
  memory.clear();
  pending.clear();
  listeners.clear();
}
