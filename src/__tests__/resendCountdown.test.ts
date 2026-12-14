import {
  RESEND_COOLDOWN_CAP_MS,
  countdownLabel,
  offsetMs,
  parseHttpDate,
  parseIso,
  remainingMs,
  retryAfterSeconds,
  waitSeconds,
} from '../lib/resend-countdown';
import { describeInMonorepo, sharedVectors } from './helpers/monorepo';
import { EMPTY_VECTORS, VECTORS, ms, type EngineVectors } from './helpers/contactEngineRows';

// ─── The resend countdown on a skewed clock ───────────────────────────────────
//
// The shared `countdown` and `retryAfter` vectors: the server's Date header
// sets the offset when readable, the local clock otherwise, and the wait is
// always capped at receipt + 30 s (Core never names a time further out), so a
// device behind never locks Resend past the code's life. The 429 reset and
// the 429 wait are pinned through the reducer by rows R8, R8b and R9.

const vectors = sharedVectors<EngineVectors>(VECTORS, EMPTY_VECTORS);

describeInMonorepo('resend countdown vectors', () => {
  it('caps at the shared cooldown', () => {
    expect(vectors.constants.resendCooldownCapMs).toBe(RESEND_COOLDOWN_CAP_MS);
  });

  for (const row of vectors.countdown) {
    it(row.name, () => {
      const received = ms(row.receivedAt);
      const offset = offsetMs({ date: row.date, receivedAtMs: received }) ?? 0;
      expect(offset).toBe(row.offsetMs);
      if (row.resendAvailableAt === null) {
        expect(row.seconds).toBeNull();
        return;
      }
      const remaining = remainingMs(row.resendAvailableAt, ms(row.now), offset, received + RESEND_COOLDOWN_CAP_MS);
      const seconds = waitSeconds(remaining);
      expect(seconds).toBe(row.seconds);
      expect(countdownLabel(seconds)).toBe(row.label);
    });
  }

  for (const row of vectors.retryAfter) {
    it(`Retry-After ${JSON.stringify(row.raw)}`, () => {
      expect(retryAfterSeconds(row.raw)).toBe(row.seconds);
    });
  }
});

describe('resend countdown', () => {
  it('parses an IMF-fixdate without Date.parse, and nothing else', () => {
    expect(parseHttpDate('Tue, 17 Nov 2026 10:00:20 GMT')).toBe(Date.UTC(2026, 10, 17, 10, 0, 20));
    expect(parseHttpDate('  Tue, 17 Nov 2026 10:00:20 GMT ')).toBe(Date.UTC(2026, 10, 17, 10, 0, 20));
    expect(parseHttpDate('Tuesday, 17-Nov-26 10:00:20 GMT')).toBeNull();
    expect(parseHttpDate('2026-11-17T10:00:20Z')).toBeNull();
    expect(parseHttpDate(null)).toBeNull();
  });

  it('parses Core ISO timestamps, with zones', () => {
    expect(parseIso('2026-11-17T10:00:50.000Z')).toBe(Date.UTC(2026, 10, 17, 10, 0, 50));
    expect(parseIso('2026-11-17T10:00:50Z')).toBe(Date.UTC(2026, 10, 17, 10, 0, 50));
    expect(parseIso('2026-11-17T11:00:50.250+01:00')).toBe(Date.UTC(2026, 10, 17, 10, 0, 50, 250));
    expect(parseIso('soon')).toBeNull();
    expect(parseIso(undefined)).toBeNull();
  });

  it('server ahead and server behind read the same honest wait', () => {
    const received = ms('2026-11-17T10:00:00.000Z');
    const cap = received + RESEND_COOLDOWN_CAP_MS;
    const ahead = offsetMs({ date: 'Tue, 17 Nov 2026 10:00:20 GMT', receivedAtMs: received })!;
    const behind = offsetMs({ date: 'Tue, 17 Nov 2026 09:59:40 GMT', receivedAtMs: received })!;
    expect(remainingMs('2026-11-17T10:00:50.000Z', received, ahead, cap)).toBe(30_000);
    expect(remainingMs('2026-11-17T10:00:10.000Z', received, behind, cap)).toBe(30_000);
  });

  it('absent or unparseable is ready; the label shows minutes unpadded', () => {
    expect(remainingMs(undefined, 0, 0, null)).toBe(0);
    expect(remainingMs('later', 0, 0, null)).toBe(0);
    expect(countdownLabel(90)).toBe('1:30');
    expect(countdownLabel(0)).toBeNull();
    expect(countdownLabel(null)).toBeNull();
  });
});
