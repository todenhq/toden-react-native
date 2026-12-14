import { VerificationApiError } from '../../services/api';
import type { EngineAnswer, JsonBody } from '../../lib/contact-engine-answer';
import type { EngineContext, EngineState, EngineStep } from '../../lib/contact-engine-model';
import { engineGeneration, engineStep, initialEngineState } from '../../lib/contact-engine-state';

// ─── Running the shared contact engine vector rows ───────────────────────────
//
// The reading rules of design M5 1.4: a row's `after` chain is applied first
// (each with its own call, response, attempt and receivedAt), `resend` with
// attempt 1 dispatches resendStarted first, a `stale` status passes the
// generation minus 1, a null response is a transport failure, and
// `retryDropped` takes the row's receivedAt as its time, and a `usedUp` row's
// `checkedEpoch` rides on its event. Split from
// the vector suite (200-line rule).

export const VECTORS = 'sdk-flutter/test/contact_engine_vectors.json';

export interface VectorResponse {
  status: number;
  headers: Record<string, string>;
  body: JsonBody | null;
}

export interface VectorRow {
  name: string;
  after?: string;
  call: 'send' | 'resend' | 'status' | 'pollExhausted' | 'usedUp' | 'retryDropped';
  response: VectorResponse | null;
  attempt?: 1 | 2;
  receivedAt?: string;
  now?: string;
  context?: { contactChannel: 'email' | 'phone'; via: string; previewMode: boolean };
  statusGeneration?: 'stale';
  /** A `usedUp` row's checked code (round 4); absent means the current code. */
  checkedEpoch?: number;
  expect: Record<string, unknown>;
}

export interface EngineVectors {
  defaults: { context: NonNullable<VectorRow['context']>; receivedAt: string; now: string; attempt: 1 | 2 };
  constants: Record<string, number | string>;
  rows: VectorRow[];
  countdown: Array<{ name: string; date: string | null; receivedAt: string; resendAvailableAt: string | null; now: string; offsetMs: number; seconds: number | null; label: string | null }>;
  retryAfter: Array<{ raw: string | null; seconds: number }>;
  messages: Array<{ name: string; key: string; serverMessage: string | null; texts: Record<string, Record<string, string>> | null; language: string; text: string }>;
  poller: {
    intervalMs: number;
    maxPolls: number;
    transportRetryDelayMs: number;
    scenarios: Array<{
      name: string;
      ticks: Array<'continue' | 'stop' | 'skip'>;
      ticksAfterRestart?: Array<'continue' | 'stop' | 'skip'>;
      fetchDurationMs?: number;
      unmountAtMs?: number;
      stopAtMs?: number;
      restartAtMs?: number;
      /** Which code the restart is for; absent reads as the same code (Flutter's runner). */
      restartFor?: 'sameCode' | 'newCode';
      fetchAtMs: number[];
      exhausted: boolean;
      exhaustedAtMs?: number[];
    }>;
  };
  requestId: { pattern: string; valid: string[]; invalid: string[] };
  texts: Record<string, string>;
  rateLimits: Array<{
    name: string; code: string; reason: string | null; retryAfterSeconds: number | null; retryAfter: string | null;
    channel: 'email' | 'phone'; key: string; waitSeconds: number | null;
  }>;
  waitPhrases: Array<{ seconds: number; key: string; count: number }>;
}

export const EMPTY_VECTORS: EngineVectors = {
  defaults: { context: { contactChannel: 'phone', via: 'sms', previewMode: false }, receivedAt: '', now: '', attempt: 1 },
  constants: {},
  rows: [],
  countdown: [],
  retryAfter: [],
  messages: [],
  poller: { intervalMs: 3000, maxPolls: 10, transportRetryDelayMs: 1000, scenarios: [] },
  requestId: { pattern: '', valid: [], invalid: [] },
  texts: {},
  rateLimits: [],
  waitPhrases: [],
};

export const ms = (iso: string): number => Date.parse(iso);

/** The error the SDK's api would have thrown for this status and body (design M5 1.2). */
export function apiErrorFor(status: number, body: JsonBody | null): VerificationApiError {
  const code = typeof body?.error === 'string' ? body.error : undefined;
  return new VerificationApiError(String(body?.message ?? body?.error ?? 'Request failed'), status, code, body ?? {});
}

function header(response: VectorResponse, name: string): string | null {
  const hit = Object.entries(response.headers).find(([key]) => key.toLowerCase() === name);
  return hit ? hit[1] : null;
}

export function answerOf(response: VectorResponse | null, receivedAtMs: number): EngineAnswer {
  if (response === null) {
    return { kind: 'transport', clock: { date: null, retryAfter: null, receivedAtMs }, error: new TypeError('Failed to fetch') };
  }
  const ok = response.status >= 200 && response.status < 300;
  return {
    kind: 'http',
    status: response.status,
    body: response.body,
    clock: { date: header(response, 'date'), retryAfter: header(response, 'retry-after'), receivedAtMs },
    error: ok ? null : apiErrorFor(response.status, response.body),
  };
}

export interface RowResult {
  state: EngineState;
  step: EngineStep;
}

export function runRow(row: VectorRow, vectors: EngineVectors): RowResult {
  const before = row.after
    ? runRow(vectors.rows.find((r) => r.name === row.after)!, vectors).state
    : initialEngineState;
  const c = row.context ?? vectors.defaults.context;
  const ctx: EngineContext = { previewMode: c.previewMode, contactChannel: c.contactChannel };
  const received = ms(row.receivedAt ?? vectors.defaults.receivedAt);
  const answer = (): EngineAnswer => answerOf(row.response, received);
  switch (row.call) {
    case 'send':
      return withState(engineStep(before, { type: 'sendAnswered', answer: answer() }, ctx));
    case 'resend': {
      const attempt = row.attempt ?? vectors.defaults.attempt;
      const started =
        attempt === 1
          ? engineStep(before, { type: 'resendStarted', requestId: String(vectors.constants.resendRequestId) }, ctx).state
          : before;
      return withState(engineStep(started, { type: 'resendAnswered', answer: answer(), attempt }, ctx));
    }
    case 'status': {
      const generation = engineGeneration(before) - (row.statusGeneration === 'stale' ? 1 : 0);
      return withState(engineStep(before, { type: 'statusAnswered', answer: answer(), generation }, ctx));
    }
    case 'pollExhausted':
      return withState(engineStep(before, { type: 'pollExhausted' }, ctx));
    case 'usedUp':
      // Round 4: the epoch the check was made for, when the row names one.
      return withState(engineStep(before, { type: 'codeUsedUp', checkedEpoch: row.checkedEpoch }, ctx));
    case 'retryDropped':
      // The automatic retry gave up behind a check, at the row's receivedAt (round 3).
      return withState(engineStep(before, { type: 'retryDropped', atMs: received }, ctx));
    default:
      throw new Error(`unknown vector call ${String((row as { call: unknown }).call)} in ${row.name}`);
  }
}

const withState = (step: EngineStep): RowResult => ({ state: step.state, step });
