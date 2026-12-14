import { VerificationApiError } from '../services/api';
import { codeLocked, createCodeCheck } from '../lib/contact-code-check';
import { RETRY_BEHIND_CHECK_MAX_MS } from '../lib/contact-engine-retry';
import { createStepGate, type StepGate } from '../lib/contact-step-gate';
import { bindEngine } from '../lib/contact-engine-binding';
import { createHarness, engineSend, legacySend, type Harness } from './helpers/engineHarness';

// ─── Round 4: the queued engine send's limit, and two driver guards ──────────
//
// Decision 3 (M5-SEC-14): a fallback or fresh send the engine queued behind a
// check waits at most 15 s from the moment it was queued. With the check
// still out then, it is dropped: nothing is sent later, nothing is reduced or
// written to the alert, and the queue no longer counts as in flight. The
// screen keeps the ready state the answer left (410: "Send a new code";
// 404: today's Resend link). QA3-02 (mutant R24): a resend tap is refused
// while the step has a check out. QA3-03 (mutant R21): the status poll skips
// while a resend waits on its automatic retry.

const paths = (h: Harness) => h.calls.map((c) => c.path);
const count = (h: Harness, path: string) => paths(h).filter((p) => p === path).length;
const START = Date.parse('2026-11-17T10:00:00.000Z');

function stalledCheck() {
  let gate: StepGate | null = null;
  const h = createHarness({ stepBusy: () => gate!.busy() });
  gate = createStepGate({ onBusy: () => undefined, engineBusy: () => h.driver.busy() });
  let reject: (e: unknown) => void = () => undefined;
  const answer = new Promise<string>((_res, rej) => (reject = rej));
  answer.catch(() => undefined);
  const check = createCodeCheck({
    gate,
    request: async () => {
      h.calls.push({ path: '/contact/check' });
      return answer;
    },
    verified: () => undefined,
    endsSession: () => false,
    engine: bindEngine(h.driver),
    dispatch: () => undefined,
    t: (key) => key,
  });
  const typed = () => check({ challengeId: 'chal_1', code: '123456', codeLength: 6, locked: codeLocked(true, h.driver.view().codeField, false) });
  return { h, typed, fail: () => reject(new VerificationApiError('That code is not correct.', 400, 'invalid_code', { error: 'invalid_code', attemptsRemaining: 2 })) };
}

describe('decision 3: a queued engine send waits at most 15 s', () => {
  const cases = [
    ['410 challenge_expired', { status: 410, body: { error: 'challenge_expired' } }, { primary: 'sendNew', codeField: 'disabled', errorKey: 'contact.error.codeExpired', resendTap: 'none' }],
    ['404 feature_unavailable', { status: 404, body: { error: 'feature_unavailable' } }, { mode: 'legacy', resendTap: 'legacySend', primary: 'verify' }],
  ] as const;

  const queueBehindCheck = async (reply: { status: number; body: Record<string, unknown> }) => {
    const s = stalledCheck();
    s.h.script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'), legacySend('chal_2'));
    s.h.script('/contact/resend', reply);
    await s.h.send();
    const release = s.h.hold('/contact/resend');
    const resend = s.h.driver.resend();
    const checked = s.typed();
    await s.h.clock.advanceBy(2000); // the resend answers 2 s into the check
    release();
    await resend;
    await s.h.settle();
    return { ...s, checked, queuedAt: s.h.clock.now() };
  };

  it.each(cases)('%s: still queued just before 15 s from queueing', async (_n, reply) => {
    const { h, queuedAt } = await queueBehindCheck(reply);
    await h.clock.advanceTo(queuedAt + RETRY_BEHIND_CHECK_MAX_MS - 1);
    expect(h.driver.busy()).toBe(true);
  });

  it.each(cases)('%s: dropped at 15 s; the late answer sends nothing and the ready state stays', async (_n, reply, ready) => {
    const { h, queuedAt, checked, fail } = await queueBehindCheck(reply);
    const alerts = h.alerts.length;
    const before = h.driver.view();
    await h.clock.advanceTo(queuedAt + RETRY_BEHIND_CHECK_MAX_MS);
    expect(h.driver.busy()).toBe(false);
    expect(h.driver.view()).toEqual(before);
    expect(h.driver.view()).toMatchObject(ready);
    fail(); // the check answers late
    await checked;
    await h.settle();
    expect(count(h, '/contact/send')).toBe(1);
    expect(h.alerts.length).toBe(alerts);
    expect(h.clock.pending()).toBe(0);
  });

  it('410: the drop leaves R7\'s codeExpired alert as the last thing written', async () => {
    const { h, queuedAt } = await queueBehindCheck(cases[0][1]);
    await h.clock.advanceTo(queuedAt + RETRY_BEHIND_CHECK_MAX_MS);
    expect(h.alerts.at(-1)).toBe('This code has expired. Request a new one.');
  });

  it('a check that answers in time still releases the send once', async () => {
    const { h, checked, fail } = await queueBehindCheck(cases[1][1]);
    await h.clock.advanceBy(RETRY_BEHIND_CHECK_MAX_MS - 2000);
    fail();
    await checked;
    await h.settle();
    expect(count(h, '/contact/send')).toBe(2);
    expect(h.clock.pending()).toBe(0); // the limit went with the queue: it cannot drop a later one
    await h.clock.advanceBy(60_000);
    expect(count(h, '/contact/send')).toBe(2);
  });
});

describe('a resend tap while a check is out (QA3-02, mutant R24)', () => {
  it('is refused, with the resend ready', async () => {
    let checking = false;
    const h = createHarness({ stepBusy: () => checking });
    h.script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    await h.send();
    expect(h.driver.view().resend).toBe('ready');
    checking = true;
    await h.driver.resend();
    expect(count(h, '/contact/resend')).toBe(0);
    checking = false;
    h.script('/contact/resend', engineSend('accepted', '2026-11-17T10:00:30.000Z'));
    await h.driver.resend();
    expect(count(h, '/contact/resend')).toBe(1);
  });
});

describe('a resend tap while the engine has a request out (QA3-02, mutant R24b)', () => {
  it('is refused while another send is in flight, with the resend ready', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'), engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    await h.send();
    expect(h.driver.view().resendTap).toBe('resend');
    const release = h.hold('/contact/send');
    const second = h.send();
    expect(h.driver.busy()).toBe(true);
    await h.driver.resend();
    expect(count(h, '/contact/resend')).toBe(0);
    release();
    await second;
  });
});

describe('the status poll while a resend waits (QA3-03, mutant R21)', () => {
  it('skips a tick that lands in the retry gap, and polls once the retry settled', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('pending', '2026-11-17T09:59:00.000Z'));
    await h.send(); // the poller starts: first tick at +3 s
    await h.clock.advanceTo(START + 2500);
    h.script('/contact/resend', null, { status: 429, body: { error: 'resend_too_soon' } });
    await h.driver.resend(); // lost: the retry is due at +3.5 s
    expect(h.driver.busy()).toBe(true);
    await h.clock.advanceTo(START + 3400);
    expect(count(h, '/contact/challenges')).toBe(0);
    await h.clock.advanceTo(START + 3500);
    expect(count(h, '/contact/resend')).toBe(2);
    h.script('/contact/challenges', engineSend('pending', '2026-11-17T09:59:00.000Z'));
    await h.clock.advanceTo(START + 6000);
    expect(count(h, '/contact/challenges')).toBe(1);
  });

  it('skips a tick while the resend itself is out', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('pending', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/resend', { status: 429, body: { error: 'resend_too_soon' } });
    await h.send();
    await h.clock.advanceTo(START + 2500);
    const release = h.hold('/contact/resend');
    const resend = h.driver.resend();
    await h.clock.advanceTo(START + 3100);
    expect(count(h, '/contact/challenges')).toBe(0);
    release();
    await resend;
  });

  it('skips a tick while the step has a check out, and polls once it answered (mutant R21b)', async () => {
    let checking = false;
    const h = createHarness({ stepBusy: () => checking });
    h.script('/contact/send', engineSend('pending', '2026-11-17T09:59:00.000Z'));
    await h.send(); // first tick at +3 s
    checking = true;
    await h.clock.advanceTo(START + 3100);
    expect(count(h, '/contact/challenges')).toBe(0);
    checking = false;
    h.script('/contact/challenges', engineSend('pending', '2026-11-17T09:59:00.000Z'));
    await h.clock.advanceTo(START + 6100);
    expect(count(h, '/contact/challenges')).toBe(1);
  });
});
