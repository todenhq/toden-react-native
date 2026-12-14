import { KEPT_REQUEST_ID_TTL_MS } from '../lib/contact-request-id';
import { createHarness, engineSend } from './helpers/engineHarness';

// ─── A kept clientRequestId does not outlive what it stood for (M5-SEC-06) ───
//
// After two lost attempts the resend id is kept so the next tap lets Core
// replay what really happened. Kept for ever, a tap minutes later had Core's
// `answerRetry` replay the earlier attempt as a 200, and the step then said a
// code was sent, cleared and unlocked the field, when nothing new went out.
// The kept id now ends: 60 s after Core last failed to answer, when the code
// is used up (Core has answered a check since), and when a resend 200 about
// another challenge is dropped (that is an answer, and it must not leave the
// control busy).

const ids = () => {
  let n = 0;
  return () => `req_tap_${String(++n).padStart(4, '0')}`;
};
const resendIds = (calls: Array<{ path: string; body?: unknown }>) =>
  calls.filter((c) => c.path === '/contact/resend').map((c) => (c.body as { clientRequestId: string }).clientRequestId);

/** A resend whose two attempts both got nothing back: the id is kept for the next tap. */
async function lostTwice(h: ReturnType<typeof createHarness>): Promise<void> {
  h.script('/contact/send', engineSend('failed', '2026-11-17T09:59:00.000Z'));
  h.script('/contact/resend', null, null);
  await h.send();
  await h.driver.resend();
  await h.clock.advanceBy(1000);
  expect(h.driver.view().resendTap).toBe('resendSameId');
}

describe('kept clientRequestId', () => {
  it('lives as long as the shared vectors say', () => {
    expect(KEPT_REQUEST_ID_TTL_MS).toBe(60_000);
  });

  it('is reused by a tap inside 60 s', async () => {
    const h = createHarness({ mint: ids() });
    await lostTwice(h);
    h.script('/contact/resend', engineSend('accepted', '2026-11-17T10:01:30.000Z'));
    await h.clock.advanceBy(KEPT_REQUEST_ID_TTL_MS - 1000);
    await h.driver.resend();
    expect(resendIds(h.calls)).toEqual(['req_tap_0001', 'req_tap_0001', 'req_tap_0001']);
  });

  it('is replaced by a new id once 60 s have passed', async () => {
    const h = createHarness({ mint: ids() });
    await lostTwice(h);
    h.script('/contact/resend', engineSend('accepted', '2026-11-17T10:01:30.000Z'));
    await h.clock.advanceBy(KEPT_REQUEST_ID_TTL_MS);
    expect(h.driver.view().resendTap).toBe('resend');
    await h.driver.resend();
    expect(resendIds(h.calls)).toEqual(['req_tap_0001', 'req_tap_0001', 'req_tap_0002']);
  });

  it('is dropped when the code is used up, so "Send a new code" asks for a new one', async () => {
    const h = createHarness({ mint: ids() });
    await lostTwice(h);
    h.driver.codeUsedUp();
    expect(h.driver.view()).toMatchObject({ primary: 'resendNew', resendTap: 'resend' });
    h.script('/contact/resend', engineSend('accepted', '2026-11-17T10:01:30.000Z'));
    await h.driver.resend();
    expect(resendIds(h.calls).at(-1)).toBe('req_tap_0002');
  });

  it('is cleared by a resend 200 about another challenge, which leaves nothing busy', async () => {
    const h = createHarness({ mint: ids() });
    h.script('/contact/send', engineSend('failed', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/resend', null, engineSend('accepted', '2026-11-17T10:01:30.000Z', 'chal_9'));
    await h.send();
    await h.driver.resend(); // lost: retried after 1 s, and that retry answers about chal_9
    await h.clock.advanceBy(1000);
    expect(h.driver.state().pendingRequestId).toBeNull();
    expect(h.driver.view()).toMatchObject({ challengeId: 'chal_1', resend: 'ready', resendTap: 'resend' });
  });

  it('keeps an id in flight when the code is used up meanwhile, so the retry still runs', async () => {
    const h = createHarness({ mint: ids() });
    h.script('/contact/send', engineSend('failed', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/resend', null, engineSend('accepted', '2026-11-17T10:01:30.000Z'));
    await h.send();
    await h.driver.resend(); // attempt 1 lost
    h.driver.codeUsedUp(); // a check answered in the gap
    await h.clock.advanceBy(1000);
    expect(resendIds(h.calls)).toEqual(['req_tap_0001', 'req_tap_0001']);
    expect(h.driver.busy()).toBe(false);
  });
});
