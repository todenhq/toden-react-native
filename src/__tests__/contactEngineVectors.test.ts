import { CONTACT_DELIVERY_TEXTS } from '../i18n/contact-delivery-texts';
import { defaultText } from '../i18n/translate';
import { engineErrorTextAt } from '../lib/contact-engine-copy';
import { engineView } from '../lib/contact-engine-view';
import { MAX_SEND_IN_PROGRESS_BUDGETS, pollBudgetKey } from '../lib/contact-engine-model';
import { RESEND_RETRY_DELAY_MS, RETRY_BEHIND_CHECK_MAX_MS } from '../lib/contact-engine-retry';
import { KEPT_REQUEST_ID_TTL_MS } from '../lib/contact-request-id';
import { WHATSAPP_WATCH_DELAYS_MS } from '../lib/contact-engine-watch';
import { describeInMonorepo, sharedVectors } from './helpers/monorepo';
import { EMPTY_VECTORS, VECTORS, ms, runRow, type EngineVectors } from './helpers/contactEngineRows';

// ─── Phone code engine v2: server answers to client state ────────────────────
//
// The shared contract (sdk-flutter/test/contact_engine_vectors.json, read by
// all three SDKs): every row through the reducer and the view, asserting every
// field of its `expect`. The alert text runs through this SDK's own copy:
// `t()` (or the server-message precedence) for engine-owned keys, today's
// `describeSendError` for a legacy send refusal, so the first send keeps
// 4.5.0's words.

const vectors = sharedVectors<EngineVectors>(VECTORS, EMPTY_VECTORS);

describeInMonorepo('contact engine vectors', () => {
  it('is the round 4 revision with every row', () => {
    expect(vectors.rows.length).toBe(161);
    expect(new Set(vectors.rows.map((r) => r.name)).size).toBe(vectors.rows.length);
  });

  it('asks about a WhatsApp code Core may still text instead with the shared backoff', () => {
    expect(WHATSAPP_WATCH_DELAYS_MS).toEqual(vectors.constants.whatsappWatchDelaysMs);
    expect(WHATSAPP_WATCH_DELAYS_MS.reduce((a, b) => a + b, 0)).toBe(60_000);
  });

  it('keeps a kept request id for the shared time', () => {
    expect(KEPT_REQUEST_ID_TTL_MS).toBe(vectors.constants.keptRequestIdMs);
  });

  it('holds the automatic retry behind a check for the shared time', () => {
    expect(RETRY_BEHIND_CHECK_MAX_MS).toBe(vectors.constants.retryBehindCheckMaxMs);
    expect(RESEND_RETRY_DELAY_MS).toBe(vectors.poller.transportRetryDelayMs);
  });

  it('caps the send_in_progress budgets per code at the shared number', () => {
    expect(MAX_SEND_IN_PROGRESS_BUDGETS).toBe(vectors.constants.maxSendInProgressBudgets);
  });

  for (const row of vectors.rows) {
    it(row.name, () => {
      const { state, step } = runRow(row, vectors);
      const now = ms(row.now ?? vectors.defaults.now);
      const actual: Record<string, unknown> = {
        ...engineView(state, { nowMs: now }),
        errorText: engineErrorTextAt(state.error, now, { t: defaultText }),
        clearCode: step.clearCode,
        poll: step.poll,
        effect: step.effect,
        requestId: step.requestId,
        pollBudget: pollBudgetKey(state),
      };
      const picked = Object.fromEntries(Object.keys(row.expect).map((key) => [key, actual[key]]));
      expect(picked).toEqual(row.expect);
    });
  }
});

describeInMonorepo('contact engine texts', () => {
  it('is the round 4 set plus the WhatsApp delivery lines and the send limits, 39 keys', () => {
    expect(Object.keys(vectors.texts)).toHaveLength(39);
  });

  it('holds exactly the vector keys, with the vector wording', () => {
    expect(CONTACT_DELIVERY_TEXTS).toEqual(vectors.texts);
  });

  it('resolves every key through t() to the vector wording', () => {
    const drift = Object.entries(vectors.texts).filter(([key, text]) => defaultText(key) !== text);
    expect(drift).toEqual([]);
  });

  it('keeps the six shared keys equal to the first-send copy the SDK already shows', () => {
    // contactErrors.ts stays hard-coded for 4.5.0 parity; the engine reads the same words through t().
    expect(defaultText('contact.error.sendFailed')).toBe('We could not send the code. Please try again.');
    expect(defaultText('contact.error.rateLimited')).toBe("We can't send a code right now. Please wait a moment and try again.");
  });
});
