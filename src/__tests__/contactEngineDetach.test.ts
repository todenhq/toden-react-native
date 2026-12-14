import { KEPT_REQUEST_ID_TTL_MS } from '../lib/contact-request-id';
import { createHarness, engineSend } from './helpers/engineHarness';

// ─── Leaving while the resend retry waits leaves nothing stuck (round 6, SEC6-01) ──
//
// A resend whose first answer is lost schedules one automatic retry 1 s later.
// A hidden or remounted step disposes the driver, which cancels that retry. It
// must also settle the state the retry was waiting on: Resend returns to a
// proper state (not busy), and the id follows the stamped 60 s rule.

const ids = () => {
  let n = 0;
  return () => `req_tap_${String(++n).padStart(4, '0')}`;
};
const resendIds = (calls: Array<{ path: string; body?: unknown }>) =>
  calls.filter((c) => c.path === '/contact/resend').map((c) => (c.body as { clientRequestId: string }).clientRequestId);

/** The first attempt got nothing back, so the retry is pending; then the step goes away and comes back. */
async function detached(h: ReturnType<typeof createHarness>): Promise<void> {
  h.script('/contact/send', engineSend('failed', '2026-11-17T09:59:00.000Z'));
  h.script('/contact/resend', null);
  await h.send();
  await h.driver.resend();
  expect(h.driver.view().resend).toBe('busy');
  h.driver.dispose();
  h.driver.resume();
}

describe('dispose while the retry waits', () => {
  it('leaves Resend ready, not busy, and nothing sent', async () => {
    const h = createHarness({ mint: ids() });
    await detached(h);
    await h.clock.advanceBy(600_000);
    expect(h.driver.state().retryPending).toBe(false);
    expect(h.driver.view().resend).not.toBe('busy');
    expect(h.driver.busy()).toBe(false);
    expect(resendIds(h.calls)).toEqual(['req_tap_0001']);
  });

  it('reuses the stamped id for a tap inside 60 s', async () => {
    const h = createHarness({ mint: ids() });
    await detached(h);
    h.script('/contact/resend', engineSend('accepted', '2026-11-17T10:05:00.000Z'));
    await h.clock.advanceBy(KEPT_REQUEST_ID_TTL_MS - 1);
    await h.driver.resend();
    expect(resendIds(h.calls)).toEqual(['req_tap_0001', 'req_tap_0001']);
  });

  it('mints a fresh id once the stamp is 60 s old', async () => {
    const h = createHarness({ mint: ids() });
    await detached(h);
    h.script('/contact/resend', engineSend('accepted', '2026-11-17T10:05:00.000Z'));
    await h.clock.advanceBy(KEPT_REQUEST_ID_TTL_MS);
    await h.driver.resend();
    expect(resendIds(h.calls)).toEqual(['req_tap_0001', 'req_tap_0002']);
  });

  it('settles an attempt 2 that is in flight when the step goes away', async () => {
    const h = createHarness({ mint: ids() });
    h.script('/contact/send', engineSend('failed', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/resend', null, engineSend('accepted', '2026-11-17T10:05:00.000Z'));
    await h.send();
    await h.driver.resend();
    const release = h.hold('/contact/resend');
    await h.clock.advanceBy(1000); // the retry fires and waits on the held answer
    h.driver.dispose();
    release();
    await h.settle();
    h.driver.resume();
    expect(h.driver.state().retryPending).toBe(false);
    expect(h.driver.view().resend).not.toBe('busy');
  });

  it('resume publishes the settled state, so the step redraws without waiting for a tick', async () => {
    const h = createHarness({ mint: ids() });
    h.script('/contact/send', engineSend('failed', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/resend', null);
    await h.send();
    await h.driver.resend();
    h.driver.dispose();
    const before = h.changes;
    h.driver.resume();
    expect(h.changes).toBe(before + 1);
  });

  it('a disposal with no retry waiting changes nothing', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    await h.send();
    const before = h.driver.state();
    h.driver.dispose();
    h.driver.resume();
    expect(h.driver.state()).toBe(before);
  });
});

// ─── The status poll across dispose and resume (round 7, QA6-02, M5-SEC7-01) ──
//
// A disposal stops the status poll; resume restarts it under the same budget
// key, so a 409 send_in_progress or a pending line still settles, and the
// count per code stands.

const PAST = '2026-11-17T09:59:00.000Z';
const LATER = '2026-11-17T10:00:30.000Z';
const polls = (calls: Array<{ path: string }>) => calls.filter((c) => c.path === '/contact/challenges').length;
const away = (h: ReturnType<typeof createHarness>): void => {
  h.driver.dispose();
  h.driver.resume();
};

describe('the status poll across dispose and resume', () => {
  it('a 409 send_in_progress is followed after resume, and Resend is not left busy', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('accepted', PAST));
    h.script('/contact/resend', { status: 409, body: { error: 'send_in_progress' } });
    await h.send();
    await h.driver.resend();
    expect(h.driver.view().resend).toBe('busy');
    away(h);
    h.script('/contact/challenges', engineSend('accepted', LATER));
    await h.clock.advanceBy(3000);
    expect(polls(h.calls)).toBe(1);
    expect([h.driver.state().inProgress, h.driver.view().resend === 'busy']).toEqual([false, false]);
  });

  it('a 409 whose budget runs out after resume still frees Resend', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('accepted', PAST));
    h.script('/contact/resend', { status: 409, body: { error: 'send_in_progress' } });
    for (let i = 0; i < 20; i += 1) h.script('/contact/challenges', engineSend('pending', PAST));
    await h.send();
    await h.driver.resend();
    away(h);
    await h.clock.advanceBy(300_000);
    expect(polls(h.calls)).toBe(10);
    expect(h.driver.view()).toMatchObject({ delivery: 'unknown', resend: 'ready' });
  });

  it('a pending line polled twice keeps polling after resume and can reach accepted', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('pending', LATER));
    h.script('/contact/challenges', engineSend('pending', LATER), engineSend('pending', LATER), engineSend('accepted', LATER));
    await h.send();
    await h.clock.advanceBy(7000);
    expect(polls(h.calls)).toBe(2);
    h.driver.dispose();
    await h.clock.advanceBy(13_000);
    expect(polls(h.calls)).toBe(2);
    h.driver.resume();
    await h.clock.advanceBy(4000);
    expect(polls(h.calls)).toBe(3);
    expect(h.driver.view().delivery).toBe('accepted');
  });

  it('resuming does not reset the budget: one code gets 10 polls in all', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('pending', LATER));
    for (let i = 0; i < 40; i += 1) h.script('/contact/challenges', engineSend('pending', LATER));
    await h.send();
    for (let i = 0; i < 10; i += 1) {
      await h.clock.advanceBy(4000);
      away(h);
    }
    await h.clock.advanceBy(300_000);
    expect(polls(h.calls)).toBe(10);
    expect(h.driver.view().delivery).toBe('unknown');
  });

  it('a disposal with no poll running starts none on resume', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('accepted', PAST));
    await h.send();
    away(h);
    await h.clock.advanceBy(120_000);
    expect(polls(h.calls)).toBe(0);
  });
});
