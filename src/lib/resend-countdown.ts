// ─── The resend countdown, honest on a skewed device clock ───────────────────
//
// Core names the time the next code can be asked for on its own clock. The
// countdown is a hint: it is read through the answer's `Date` header when one
// is readable (offset = Date - local receipt) and otherwise on the local clock,
// and it is always capped at receipt + 30 s, because Core never names a time
// further than its cooldown past its own clock and its clock at answer time is
// at or before our receipt. So a device minutes behind still reads an honest
// 0:30, never a lock past the code's life. Pure, one parser in three
// languages (web lib/resend-countdown.ts, Flutter config/resend_countdown.dart),
// pinned by the `countdown` and `retryAfter` vectors.

import type { ResendAt } from './contact-engine-answer';

/** Core's cooldown after each delivery: the most it ever names past its clock. */
export const RESEND_COOLDOWN_CAP_MS = 30_000;
/** Local wait after a resend refused as rate limited (no Retry-After from Core). */
export const RATE_LIMITED_WAIT_MS = 30_000;
/** Local wait after any other refusal, or a second answer from a gateway. */
export const CATCH_ALL_WAIT_MS = 5_000;
export const DEFAULT_RETRY_AFTER_SECONDS = 5;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const HTTP_DATE =
  /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), (\d{2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4}) (\d{2}):(\d{2}):(\d{2}) GMT$/;
const ISO =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})$/;

/**
 * An IMF-fixdate (`Tue, 17 Nov 2026 10:00:20 GMT`), or null. Not `Date.parse`:
 * Hermes is unreliable with RFC 1123. The weekday is not cross-checked.
 */
export function parseHttpDate(raw: unknown): number | null {
  if (typeof raw !== 'string') return null;
  const m = HTTP_DATE.exec(raw.trim());
  if (!m) return null;
  const month = MONTHS.indexOf(m[3]!);
  return Date.UTC(Number(m[4]), month, Number(m[2]), Number(m[5]), Number(m[6]), Number(m[7]));
}

/** An ISO 8601 timestamp with a zone (what Core sends), or null. */
export function parseIso(raw: unknown): number | null {
  if (typeof raw !== 'string') return null;
  const m = ISO.exec(raw.trim());
  if (!m) return null;
  const ms = Number((m[7] ?? '0').slice(0, 3).padEnd(3, '0'));
  const utc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]), ms);
  const zone = m[8]!;
  if (zone === 'Z') return utc;
  const sign = zone.startsWith('-') ? -1 : 1;
  const minutes = Number(zone.slice(1, 3)) * 60 + Number(zone.slice(4, 6));
  return utc - sign * minutes * 60_000;
}

/** Server clock minus local receipt, or null when the `Date` header is unreadable. */
export function offsetMs(clock: { date: string | null; receivedAtMs: number }): number | null {
  const server = parseHttpDate(clock.date);
  return server === null ? null : server - clock.receivedAtMs;
}

/**
 * Milliseconds until the next code may be asked for, floored at 0. An absent
 * or unparseable time is 0 (ready: the server polices it). Callers check for
 * null ("no further code") before asking.
 */
export function remainingMs(resendAt: ResendAt, nowMs: number, offset: number, capAtMs: number | null): number {
  const at = parseIso(resendAt);
  if (at === null) return 0;
  const raw = at - (nowMs + offset);
  const capped = capAtMs === null ? raw : Math.min(raw, capAtMs - nowMs);
  return Math.max(0, capped);
}

/** Whole seconds shown for a wait, rounded up. */
export const waitSeconds = (remaining: number): number => Math.ceil(remaining / 1000);

/** `m:ss` (minutes unpadded) for a positive wait, else null. */
export function countdownLabel(seconds: number | null): string | null {
  if (seconds === null || seconds <= 0) return null;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** `Retry-After` in seconds: a plain integer clamped to 1..60, else 5. */
export function retryAfterSeconds(raw: string | null | undefined): number {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!/^\d+$/.test(trimmed)) return DEFAULT_RETRY_AFTER_SECONDS;
  return Math.min(60, Math.max(1, Number(trimmed)));
}
