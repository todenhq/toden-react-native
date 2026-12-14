import { defaultText } from '../i18n/translate';
import { retryAfterSeconds } from '../lib/resend-countdown';
import { engineErrorText } from '../lib/contact-engine-copy';
import {
  MAX_RATE_LIMIT_WAIT_SECONDS, errorNow, isRateLimitCode, rateLimitCopy, rateLimitWaitSeconds, waitPhrase,
} from '../lib/contact-rate-limit';
import { describeInMonorepo, sharedVectors } from './helpers/monorepo';
import { EMPTY_VECTORS, VECTORS, type EngineVectors } from './helpers/contactEngineRows';

// Why Core would not send a code, from the table the three SDKs share
// (sdk-flutter/test/contact_engine_vectors.json `rateLimits`, `waitPhrases`).

const vectors = sharedVectors<EngineVectors>(VECTORS, EMPTY_VECTORS);

describeInMonorepo('send limits (shared vectors)', () => {
  it('counts down at most as long as the table says', () => {
    expect(MAX_RATE_LIMIT_WAIT_SECONDS).toBe(vectors.constants.maxRateLimitWaitSeconds);
  });

  it.each(vectors.rateLimits.map((row) => [row.name, row] as const))('%s', (_name, row) => {
    expect(isRateLimitCode(row.code)).toBe(true);
    const body = {
      error: row.code,
      ...(row.reason ? { reason: row.reason } : {}),
      ...(row.retryAfterSeconds !== null ? { retryAfterSeconds: row.retryAfterSeconds } : {}),
    };
    const wait = rateLimitWaitSeconds(body, row.retryAfter);
    expect(rateLimitCopy(row.reason, wait, row.channel)).toEqual({ key: row.key, waitSeconds: row.waitSeconds });
  });

  it.each(vectors.waitPhrases.map((row) => [row.seconds, row] as const))('%s seconds', (_s, row) => {
    expect(waitPhrase(row.seconds)).toEqual({ key: row.key, count: row.count });
  });
});

describe('send limit words', () => {
  const session = { key: 'contact.error.sessionCodeLimit', source: 'engine' as const, serverMessage: null, cause: null };

  it('names the organisation when a verification has had all its codes', () => {
    expect(engineErrorText(session, { t: defaultText, orgName: 'Acme Bank' })).toBe(
      "You've reached the number of codes for this verification. Please start again or contact Acme Bank.",
    );
    expect(engineErrorText(session, { t: defaultText })).toBe(
      "You've reached the number of codes for this verification. Please start again or contact the organisation that asked you to verify.",
    );
  });

  it('counts a known wait down and is gone when it is over', () => {
    const waiting = { ...session, key: 'contact.error.waitSeconds', waitUntilMs: 30_000 };
    expect(errorNow(waiting, 0)).toEqual({ error: waiting, waitSeconds: 30, count: 30 });
    expect(errorNow(waiting, 29_500).count).toBe(1);
    expect(errorNow(waiting, 30_000)).toEqual({ error: null, waitSeconds: null });
    expect(errorNow(session, 99_000)).toEqual({ error: session, waitSeconds: null });
  });

  it('is not a send limit for any other refusal', () => {
    expect([isRateLimitCode('send_failed'), isRateLimitCode(null)]).toEqual([false, false]);
  });
});

it('an oversized Retry-After or retryAfterSeconds never throws and is no wait (security review L4)', () => {
  const huge = '99999999999999999999999';
  expect(retryAfterSeconds(huge)).toBe(60);
  expect(rateLimitWaitSeconds(null, huge)).toBeNull();
  expect(rateLimitWaitSeconds({ retryAfterSeconds: huge }, null)).toBeNull();
  expect(rateLimitWaitSeconds({ retryAfterSeconds: 1e30 }, null)).toBeNull();
});

