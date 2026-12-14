import { createStepGate } from '../lib/contact-step-gate';
import { otherChannelOpen } from '../lib/contact-engine-links';
import type { ResendView } from '../lib/contact-engine-view';

// ─── The step's taps: one request at a time (review M5-SEC-02, M5-SEC-03) ────
//
// The contact step's `busy` is React state, so it is still false in the
// render after a first tap: two fast taps on "Send a new code" both saw it
// false and both posted /contact/send. The gate counts requests in a closure,
// read synchronously, and refuses a tap while the step or the engine has one
// out; the engine's own fallback and fresh sends run through it uncounted as
// taps. The other-channel link waits while Core's cooldown runs.

const deferred = () => {
  let resolve: () => void = () => undefined;
  let reject: (e: unknown) => void = () => undefined;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe('step gate', () => {
  it('refuses a second tap while the first is out, without touching busy', async () => {
    const busy: boolean[] = [];
    const gate = createStepGate({ onBusy: (b) => busy.push(b), engineBusy: () => false });
    const first = deferred();
    const work = jest.fn(() => first.promise);
    const a = gate.tap(work);
    const b = gate.tap(work);
    await b;
    expect(work).toHaveBeenCalledTimes(1);
    expect(busy).toEqual([true]);
    first.resolve();
    await a;
    expect(busy).toEqual([true, false]);
    expect(gate.busy()).toBe(false);
  });

  it('refuses a tap while the engine has a resend out or waiting on its retry', async () => {
    let engine = true;
    const gate = createStepGate({ onBusy: () => undefined, engineBusy: () => engine });
    const work = jest.fn(async () => undefined);
    await gate.tap(work);
    expect(work).not.toHaveBeenCalled();
    engine = false;
    await gate.tap(work);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it("runs the engine's own send even beside a check, and stays busy until both settle", async () => {
    const busy: boolean[] = [];
    const gate = createStepGate({ onBusy: (b) => busy.push(b), engineBusy: () => true });
    const check = deferred();
    const send = deferred();
    const a = gate.run(() => check.promise);
    const b = gate.run(() => send.promise);
    check.resolve();
    await a;
    expect(gate.busy()).toBe(true);
    send.resolve();
    await b;
    expect(gate.busy()).toBe(false);
    expect(busy.at(-1)).toBe(false);
  });

  it('clears busy when the work throws', async () => {
    const gate = createStepGate({ onBusy: () => undefined, engineBusy: () => false });
    await expect(gate.tap(async () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    expect(gate.busy()).toBe(false);
  });
});

describe('the other-channel link in engine mode', () => {
  const cases: Array<[ResendView, boolean]> = [
    ['countdown', false],
    ['retryWait', false],
    ['busy', false],
    ['ready', true],
    // No resend can happen: the link may be the only way to another channel.
    ['hidden', true],
  ];
  it.each(cases)('resend %s: open %s', (resend, open) => {
    expect(otherChannelOpen(resend)).toBe(open);
  });
});
