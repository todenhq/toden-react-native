import { RETRY_BEHIND_CHECK_MAX_MS, scheduleRetry } from '../lib/contact-engine-retry';
import { createFakeClock } from './helpers/fakeTimers';
import { createHarness, engineSend } from './helpers/engineHarness';

// ─── The automatic retry waits behind a check, for at most 15 s ──────────────
//
// Round 3 decision 3 (review M5-SEC-09). The one automatic retry is due 1 s
// after attempt 1 got no answer. A check out then holds it, re-checked every
// 1 s; once 15 s have passed since it was due with the check still out, it is
// dropped (`retryDropped`): nothing is sent, and the id is stamped so the
// next tap reuses it for 60 s at most. Before, the hold had no limit, so a
// check stalled for minutes kept every tap refused and replayed a stale id.

const T0 = Date.parse('2026-11-17T10:00:00.000Z');
const resendIds = (calls: Array<{ path: string; body?: unknown }>) =>
  calls.filter((c) => c.path === '/contact/resend').map((c) => (c.body as { clientRequestId: string }).clientRequestId);

describe('scheduleRetry', () => {
  const setup = (checking: () => boolean) => {
    const clock = createFakeClock(0);
    const fired: number[] = [];
    const dropped: number[] = [];
    const retry = scheduleRetry({
      timers: clock.timers,
      now: clock.now,
      checking,
      fire: () => fired.push(clock.now()),
      drop: (atMs) => dropped.push(atMs),
    });
    return { clock, fired, dropped, retry };
  };

  it('fires 1 s after it is scheduled when no check is out', async () => {
    const { clock, fired, retry } = setup(() => false);
    await clock.advanceBy(999);
    expect(fired).toEqual([]);
    expect(retry.active()).toBe(true);
    await clock.advanceBy(1);
    expect(fired).toEqual([1000]);
    expect(retry.active()).toBe(false);
  });

  it('re-checks every 1 s behind a check and fires once it has answered', async () => {
    let checking = true;
    const { clock, fired, dropped } = setup(() => checking);
    await clock.advanceBy(4500);
    checking = false;
    await clock.advanceBy(10_000);
    expect(fired).toEqual([5000]);
    expect(dropped).toEqual([]);
  });

  it('is dropped 15 s after it was due when the check is still out, never sooner', async () => {
    const { clock, fired, dropped, retry } = setup(() => true);
    await clock.advanceTo(1000 + RETRY_BEHIND_CHECK_MAX_MS - 1);
    expect(dropped).toEqual([]);
    expect(retry.active()).toBe(true);
    await clock.advanceTo(1000 + RETRY_BEHIND_CHECK_MAX_MS);
    expect(dropped).toEqual([16_000]);
    expect(fired).toEqual([]);
    expect(retry.active()).toBe(false);
    expect(clock.pending()).toBe(0);
  });

  it('cancel stops it', async () => {
    const { clock, fired, dropped, retry } = setup(() => true);
    await clock.advanceBy(3000);
    retry.cancel();
    await clock.advanceBy(60_000);
    expect([fired, dropped, retry.active(), clock.pending()]).toEqual([[], [], false, 0]);
  });
});

describe('driver: the retry behind a check', () => {
  const lostResend = (checking: () => boolean) => {
    const h = createHarness({ stepBusy: checking });
    h.script('/contact/send', engineSend('failed', '2026-11-17T09:59:00.000Z'));
    return h;
  };

  it('(b) a check that answers within 15 s is followed by attempt 2 with the same id', async () => {
    let checking = false;
    const h = lostResend(() => checking);
    h.script('/contact/resend', null, engineSend('accepted', '2026-11-17T10:00:30.000Z'));
    await h.send();
    await h.driver.resend(); // no answer at 10:00:00: attempt 2 is due at 10:00:01
    checking = true;
    await h.clock.advanceTo(T0 + 14_000);
    expect(resendIds(h.calls)).toHaveLength(1);
    expect(h.driver.view().resend).toBe('busy');
    checking = false;
    await h.clock.advanceTo(T0 + 15_000);
    expect(resendIds(h.calls)).toHaveLength(2);
    expect(new Set(resendIds(h.calls)).size).toBe(1);
    expect(h.driver.view().delivery).toBe('accepted');
  });

  it('(c) a check still out at the drop gives no attempt 2, then the id is reused inside 60 s', async () => {
    let checking = false;
    const h = lostResend(() => checking);
    h.script('/contact/resend', null, { status: 429, body: { error: 'resend_too_soon' } });
    await h.send();
    await h.driver.resend();
    checking = true;
    await h.clock.advanceTo(T0 + 15_999);
    expect(h.driver.view().resend).toBe('busy');
    await h.clock.advanceTo(T0 + 16_000); // R20c: dropped at 10:00:16
    expect(resendIds(h.calls)).toHaveLength(1);
    expect(h.driver.view()).toMatchObject({ resend: 'ready', resendTap: 'resendSameId', errorKey: null });
    expect(h.driver.busy()).toBe(false);
    expect(h.clock.pending()).toBe(0);
    // The send answer, the tap and attempt 1 each wrote the slot; the drop writes nothing.
    expect(h.alerts).toEqual([null, null, null]);
    checking = false;
    await h.clock.advanceTo(T0 + 60_000);
    await h.driver.resend(); // 10:01:00, 44 s after the drop
    const ids = resendIds(h.calls);
    expect(ids).toHaveLength(2);
    expect(ids[1]).toBe(ids[0]);
  });

  it('(c) the dropped id expires 60 s after the drop', async () => {
    let checking = false;
    const h = lostResend(() => checking);
    h.script('/contact/resend', null, { status: 429, body: { error: 'resend_too_soon' } });
    await h.send();
    await h.driver.resend();
    checking = true;
    await h.clock.advanceTo(T0 + 16_000);
    checking = false;
    await h.clock.advanceTo(T0 + 76_000);
    expect(h.driver.view().resendTap).toBe('resend');
    await h.driver.resend();
    const ids = resendIds(h.calls);
    expect(ids).toHaveLength(2);
    expect(ids[1]).not.toBe(ids[0]);
  });
});
