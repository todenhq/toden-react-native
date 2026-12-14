import { createResendFocusWatch, resendControlShape } from '../lib/contact-resend-focus';
import type { EngineView } from '../lib/contact-engine-view';
import { createHarness, engineSend, type Harness } from './helpers/engineHarness';

// ─── Focus hand-off only after the person's own tap (review M5R3-A11Y-04) ────
//
// React Native cannot tell whether the resend control held accessibility
// focus, so the hand-off used to fire on ANY change that took the button
// away, a timer's or a poll's included, moving a screen-reader user who was
// reading elsewhere (and, on the code path, opening the keyboard). Now it
// fires only after a transition the person caused: a tap on the resend
// control or the primary, followed by the answer to it. A tap that changes
// nothing, a countdown ending (U1 to U2) and a poll (P10) hand off nothing.
// The hook (screens/useResendFocusHandoff.ts) runs this watch on each commit.

const START = Date.parse('2026-11-17T10:00:00.000Z');

/** One commit, as the step renders it: the shape, whether a request is out, and the field. */
const commitOf = (h: Harness, at = START) => {
  const view: EngineView = h.driver.view(at);
  const busy = h.driver.busy();
  return [resendControlShape(view, busy), busy, view.codeField] as const;
};

async function readyToResend(): Promise<Harness> {
  const h = createHarness();
  h.script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'));
  await h.send();
  return h;
}

describe('a tap the person made', () => {
  it.each([
    ['R10 limit', { status: 429, body: { error: 'resend_limit_reached' } }, 'code'],
    ['R11 paused', { status: 429, body: { error: 'resend_paused' } }, 'code'],
    ['R7 410', { status: 410, body: { error: 'challenge_expired' } }, 'primary'],
  ] as const)('%s: the answer that takes the button away hands focus on', async (_n, reply, target) => {
    const h = await readyToResend();
    h.script('/contact/send', { status: 429, body: { error: 'send_rate_limited' } }); // R7's fresh send is refused
    const watch = createResendFocusWatch('button');
    watch.tapped();
    const release = h.hold('/contact/resend');
    h.script('/contact/resend', reply);
    const resend = h.driver.resend();
    expect(watch.commit(...commitOf(h))).toBeNull(); // in flight: still a busy button
    release();
    await resend;
    expect(watch.commit(...commitOf(h))).toBe(target);
    expect(watch.commit(...commitOf(h))).toBeNull(); // spent
  });

  it('a tap whose answer keeps the button hands nothing on, and later changes stay quiet', async () => {
    const h = await readyToResend();
    h.script('/contact/resend', engineSend('accepted', '2026-11-17T10:00:30.000Z'));
    const watch = createResendFocusWatch('button');
    watch.tapped();
    await h.driver.resend();
    expect(watch.commit(...commitOf(h))).toBeNull(); // a countdown: still a button
    h.driver.codeUsedUp(2);
    expect(watch.commit(...commitOf(h, START + 30_000))).toBeNull(); // the countdown ends: none
  });
});

describe('changes the person did not cause', () => {
  it('U1 to U2: a countdown ending under "Send a new code" hands nothing on', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('accepted', '2026-11-17T10:00:30.000Z'));
    await h.send();
    h.driver.codeUsedUp(1);
    const watch = createResendFocusWatch(commitOf(h)[0]);
    expect(commitOf(h)[0]).toBe('button');
    expect(commitOf(h, START + 30_000)[0]).toBe('none');
    expect(watch.commit(...commitOf(h, START + 30_000))).toBeNull();
  });

  it('P10: a poll that ends resend hands nothing on (no keyboard opened)', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('pending', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/challenges', { status: 200, body: { challengeId: 'chal_1', verified: false, delivery: { status: 'accepted', sendCount: 1, resendAvailableAt: null } } });
    await h.send();
    const watch = createResendFocusWatch(commitOf(h)[0]);
    await h.clock.advanceTo(START + 3000);
    expect(commitOf(h, START + 3000)[0]).toBe('none');
    expect(watch.commit(...commitOf(h, START + 3000))).toBeNull();
  });

  it('a tap that was refused (nothing went out) is forgotten', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('accepted', '2026-11-17T10:00:30.000Z'));
    await h.send();
    const watch = createResendFocusWatch('button');
    watch.tapped(); // on a counting-down control: nothing happens
    expect(watch.commit(...commitOf(h))).toBeNull();
    h.driver.codeUsedUp(1);
    expect(watch.commit(...commitOf(h, START + 30_000))).toBeNull();
  });
});
