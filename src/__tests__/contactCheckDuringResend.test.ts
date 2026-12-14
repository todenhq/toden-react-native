import { VerificationApiError } from '../services/api';
import { codeLocked, createCodeCheck } from '../lib/contact-code-check';
import { createStepGate, type StepGate } from '../lib/contact-step-gate';
import { bindEngine } from '../lib/contact-engine-binding';
import { createHarness, engineSend, legacySend, type Harness } from './helpers/engineHarness';

// ─── Checks and resends: one rule (round 3 decision 3) ───────────────────────
//
// (a) A code typed while a resend is out is checked, once: the field stays
//     enabled, and only a send or another check holds a check back.
// (d) A send the engine asks for itself (404 `feature_unavailable` falls back
//     to /contact/send, 410 starts a fresh one) waits for a check that is out
//     and then runs once. It never runs after a check that verified, after the
//     session ended, after unmount, or for a challenge no longer on screen.
// (b) and (c), the retry behind a check: contactRetryBehindCheck.test.ts.

const deferred = <T>() => {
  let resolve: (v: T) => void = () => undefined;
  let reject: (e: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};
const paths = (h: Harness) => h.calls.map((c) => c.path);
const sends = (h: Harness) => paths(h).filter((p) => p === '/contact/send').length;

function step(endsSession: (err: unknown) => boolean = () => false) {
  let gate: StepGate | null = null;
  const h = createHarness({ stepBusy: () => gate!.busy() });
  gate = createStepGate({ onBusy: () => undefined, engineBusy: () => h.driver.busy() });
  const answer = deferred<string>();
  // A check that never ran (a refused one) leaves this unread: fail on the assertions, not the process.
  answer.promise.catch(() => undefined);
  const check = createCodeCheck({
    gate,
    request: async () => {
      h.calls.push({ path: '/contact/check' });
      return answer.promise;
    },
    verified: () => undefined,
    endsSession,
    engine: bindEngine(h.driver),
    dispatch: () => undefined,
    t: (key) => key,
  });
  const typed = () =>
    check({ challengeId: 'chal_1', code: '123456', codeLength: 6, locked: codeLocked(true, h.driver.view().codeField, false) });
  return { h, gate, answer, typed };
}

describe('(a) a full code typed while a resend is out', () => {
  it('posts exactly one /contact/check, beside the resend', async () => {
    const { h, answer, typed } = step();
    h.script('/contact/send', engineSend('failed', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/resend', engineSend('accepted', '2026-11-17T10:00:30.000Z'));
    await h.send();
    const release = h.hold('/contact/resend');
    const resend = h.driver.resend();
    expect(h.driver.busy()).toBe(true);
    expect(h.driver.view().codeField).toBe('enabled');
    const auto = typed(); // the last digit's auto-submit
    const tap = typed(); // then Verify, while that check is out: held back
    expect(paths(h)).toEqual(['/contact/send', '/contact/resend', '/contact/check']);
    answer.resolve('proof_1');
    release();
    await Promise.all([auto, tap, resend]);
    expect(paths(h).filter((p) => p === '/contact/check')).toHaveLength(1);
  });

  it('a person tapping a send stays refused while the check is out (M5-SEC-01)', async () => {
    const { h, gate, answer, typed } = step();
    h.script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    await h.send();
    const pending = typed();
    const work = jest.fn(async () => undefined);
    await gate.tap(work);
    await gate.check(work);
    expect(work).not.toHaveBeenCalled();
    answer.resolve('proof_1');
    await pending;
  });
});

describe('(d) the engine\'s own send behind a check', () => {
  const setup = (resendReply: { status: number; body: Record<string, unknown> }, endsSession?: () => boolean) => {
    const s = step(endsSession);
    s.h.script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'), legacySend('chal_2'));
    s.h.script('/contact/resend', resendReply);
    return s;
  };
  const cases = [
    ['404 feature_unavailable', { status: 404, body: { error: 'feature_unavailable' } }],
    ['410 challenge_expired', { status: 410, body: { error: 'challenge_expired' } }],
  ] as const;

  /** Resend out, then a code typed: the resend answers while the check is out. */
  const resendThenCheck = async (s: ReturnType<typeof setup>) => {
    await s.h.send();
    const release = s.h.hold('/contact/resend');
    const resend = s.h.driver.resend();
    const checked = s.typed();
    release();
    await resend;
    await s.h.settle();
    return { checked }; // wrapped: an async function returning it would wait for it
  };

  it.each(cases)('%s: one /contact/send once the check has answered', async (_name, reply) => {
    const s = setup(reply);
    const { h, answer } = s;
    const { checked } = await resendThenCheck(s);
    expect(sends(h)).toBe(1); // queued, not refused and not beside the check
    expect(h.driver.busy()).toBe(true);
    answer.reject(new VerificationApiError('That code is not correct.', 400, 'invalid_code', { error: 'invalid_code', attemptsRemaining: 2 }));
    await checked;
    await h.settle();
    expect(sends(h)).toBe(2);
    expect(paths(h).at(-1)).toBe('/contact/send');
    expect(h.driver.view().challengeId).toBe('chal_2');
  });

  it.each(cases)('%s: no send when the check verified the code', async (_name, reply) => {
    const s = setup(reply);
    const { h, answer } = s;
    const { checked } = await resendThenCheck(s);
    expect(h.driver.busy()).toBe(true);
    answer.resolve('proof_1');
    await checked;
    await h.settle();
    expect(sends(h)).toBe(1);
    expect(h.driver.busy()).toBe(false);
  });

  it.each(cases)('%s: no send when the check ended the session', async (_name, reply) => {
    const s = setup(reply, () => true);
    const { h, answer } = s;
    const { checked } = await resendThenCheck(s);
    answer.reject(new VerificationApiError('Session declined', 409, 'session_declined', { error: 'session_declined' }));
    await checked;
    await h.settle();
    expect(sends(h)).toBe(1);
    expect(h.driver.busy()).toBe(false);
  });

  // A changed challenge cannot happen while a send is queued (every other
  // send is refused as busy then); the driver's guard for it is defensive.
  it('no send once the step has unmounted', async () => {
    const s = setup(cases[1][1]);
    const { h, answer } = s;
    const { checked } = await resendThenCheck(s);
    h.driver.dispose();
    answer.reject(new TypeError('Network request failed'));
    await checked;
    await h.settle();
    expect(sends(h)).toBe(1);
  });

  it('runs at once when no check is out', async () => {
    const { h } = setup(cases[0][1]);
    await h.send();
    await h.driver.resend();
    await h.settle();
    expect(sends(h)).toBe(2);
  });
});
