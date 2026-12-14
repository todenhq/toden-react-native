// ─── The id that makes a resend tap safe to retry ────────────────────────────
//
// `POST /contact/resend` carries a `clientRequestId`: one per user tap, reused
// only when Core gave no answer (nothing came back, or a gateway's 5xx page),
// so a request that did reach Core is answered by replay, never sent twice.
// Any answer from Core ends it (lib/contact-engine-resend.ts). A v4 UUID from
// utils/uuid.ts, checked against Core's pattern; a mint that ever fails it is
// replaced. Design M5 4.2.

import { uuid } from '../utils/uuid';
import { stepOf, type EngineState, type EngineStep } from './contact-engine-model';

export const CLIENT_REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

export const isClientRequestId = (value: unknown): value is string =>
  typeof value === 'string' && CLIENT_REQUEST_ID_PATTERN.test(value);

/**
 * How long an id kept after Core did not answer (two attempts lost) is reused
 * (the shared `keptRequestIdMs`). Past it, or once Core has since answered for
 * the challenge (a status 200, a used-up check), Core's replay of that old
 * attempt would read as a new code when none was sent (review M5-SEC-06).
 * Mirrors Flutter's keptRequestId / dropKeptRequestId.
 */
export const KEPT_REQUEST_ID_TTL_MS = 60_000;

/** The id the next resend tap reuses, or null to mint one. */
export function keptRequestId(state: EngineState, nowMs: number): string | null {
  const at = state.pendingRequestIdAtMs;
  if (at === null || nowMs - at >= KEPT_REQUEST_ID_TTL_MS) return null;
  return state.pendingRequestId;
}

/**
 * Core has answered for this challenge since the id was kept: drop it. An id
 * still in flight (no time yet) stays, so its automatic retry still runs.
 */
export function dropKeptRequestId(state: EngineState): EngineStep {
  if (state.pendingRequestId === null || state.pendingRequestIdAtMs === null) return stepOf(state);
  return stepOf({ ...state, pendingRequestId: null, pendingRequestIdAtMs: null }, { requestId: 'clear' });
}

/** A fresh id for one resend tap. */
export function newClientRequestId(mint: () => string = uuid): string {
  for (let i = 0; i < 3; i += 1) {
    const id = mint();
    if (isClientRequestId(id)) return id;
  }
  // Never reached with a working mint; still always a valid id.
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10).padEnd(8, '0')}`;
}
