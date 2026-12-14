import { VerificationApiError } from '../services/api';
import { CODE_USED_UP_MESSAGE } from '../services/contactErrors';
import { INITIAL_CODE_ENTRY, codeEntryReducer, type CodeEntryEvent, type CodeEntryState } from '../lib/contact-code-state';
import { codeLocked, createCodeCheck, primaryAction, type CheckOutcome } from '../lib/contact-code-check';
import { createStepGate } from '../lib/contact-step-gate';
import { bindEngine } from '../lib/contact-engine-binding';
import { defaultText } from '../i18n/translate';
import { createHarness, engineSend } from './helpers/engineHarness';

// ─── The step's check, as plain code (review M5-QA2-03, round 3 decision 4) ──
//
// The hook only passes raw inputs; every decision a mutant could break lives
// here and runs under jest: the lock (legacy keeps 4.5.0's used-up lock,
// engine mode reads the engine's field), the guard, the call, and what a
// used-up answer does in each mode. Mutants R7 (`locked = engineMode ? ... :
// false`) and R4 (no `engine.codeUsedUp()`) each fail a test below. Round 4
// decision 1: a check belongs to the code it checked; a used-up answer for a
// code a resend has since replaced neither locks nor tells the engine.

const wrong = (attemptsRemaining: number) =>
  new VerificationApiError('That code is not correct.', 400, 'invalid_code', { error: 'invalid_code', attemptsRemaining });

function rig(options: { engineMode?: () => boolean; answer?: () => Promise<string>; endsSession?: (e: unknown) => boolean } = {}) {
  const h = createHarness();
  let entry: CodeEntryState = INITIAL_CODE_ENTRY;
  const outcomes: CheckOutcome[] = [];
  const checks: string[] = [];
  const verified: string[] = [];
  const usedUp: Array<number | undefined> = [];
  const gate = createStepGate({ onBusy: () => undefined, engineBusy: () => h.driver.busy() });
  const binding = bindEngine(h.driver);
  const check = createCodeCheck({
    gate,
    request: async (challengeId, code) => {
      checks.push(`${challengeId}:${code}`);
      return (options.answer ?? (async () => 'proof_1'))();
    },
    verified: (token) => verified.push(token),
    endsSession: options.endsSession ?? (() => false),
    engine: {
      ...binding,
      isEngineMode: options.engineMode ?? binding.isEngineMode,
      codeUsedUp: (epoch) => {
        usedUp.push(epoch);
        binding.codeUsedUp(epoch);
      },
      checkSettled: (outcome) => {
        outcomes.push(outcome);
        binding.checkSettled(outcome);
      },
    },
    dispatch: (event: CodeEntryEvent) => (entry = codeEntryReducer(entry, event)),
    t: defaultText,
  });
  return { h, gate, check, checks, outcomes, verified, usedUp, entry: () => entry };
}

describe('codeLocked', () => {
  it("legacy keeps 4.5.0's used-up lock (mutant R7)", () => {
    expect(codeLocked(false, 'none', true)).toBe(true);
    expect(codeLocked(false, 'none', false)).toBe(false);
  });

  it("engine mode reads the engine's field, not the legacy flag", () => {
    expect(codeLocked(true, 'disabled', false)).toBe(true);
    expect(codeLocked(true, 'enabled', true)).toBe(false);
  });
});

describe('the check', () => {
  it('legacy: a used-up answer locks the field and the next check posts nothing (mutant R7)', async () => {
    const r = rig({ engineMode: () => false, answer: async () => Promise.reject(wrong(0)) });
    const input = () => ({ challengeId: 'chal_1', code: '123456', codeLength: 6, locked: codeLocked(false, 'none', r.entry().usedUp) });
    await r.check(input());
    expect(r.entry()).toMatchObject({ usedUp: true, error: CODE_USED_UP_MESSAGE });
    await r.check(input());
    expect(r.checks).toEqual(['chal_1:123456']);
  });

  it('engine mode: a used-up answer tells the engine, which offers the resend (mutant R4)', async () => {
    const r = rig({ answer: async () => Promise.reject(wrong(0)) });
    r.h.script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    await r.h.send();
    await r.check({ challengeId: 'chal_1', code: '123456', codeLength: 6, locked: false });
    expect(r.h.driver.view()).toMatchObject({ primary: 'resendNew', codeField: 'disabled', resendTap: 'resend' });
    expect(r.entry()).toMatchObject({ code: '', usedUp: false, error: CODE_USED_UP_MESSAGE });
    expect(r.outcomes).toEqual(['answered']);
  });

  it('engine mode: a used-up answer for the code on screen tells the engine which code it checked', async () => {
    const r = rig({ answer: async () => Promise.reject(wrong(0)) });
    r.h.script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    await r.h.send();
    await r.check({ challengeId: 'chal_1', code: '123456', codeLength: 6, locked: false });
    expect(r.usedUp).toEqual([1]);
    expect(r.h.driver.view().codeField).toBe('disabled');
  });

  it('engine mode: a used-up answer for a code a resend replaced meanwhile does not lock (decision 1, QA3-01)', async () => {
    let fail: (e: unknown) => void = () => undefined;
    const r = rig({ answer: () => new Promise<string>((_ok, no) => (fail = no)) });
    r.h.script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    r.h.script('/contact/resend', engineSend('pending', '2026-11-17T10:00:30.000Z'));
    await r.h.send();
    const release = r.h.hold('/contact/resend');
    const resend = r.h.driver.resend(); // the resend is out
    const checked = r.check({ challengeId: 'chal_1', code: '123456', codeLength: 6, locked: false }); // the old code
    release();
    await resend; // the resent code lands while the check is out: epoch 2
    fail(wrong(0));
    await checked;
    expect(r.usedUp).toEqual([]);
    expect(r.h.driver.view()).toMatchObject({ primary: 'verify', codeField: 'enabled' });
    expect(r.entry()).toEqual({ code: '', usedUp: false, error: 'This code is no longer valid. Request a new one.', attemptsLeft: undefined });
    expect(r.outcomes).toEqual(['answered']);
  });

  it('a stale answer that is a plain wrong code keeps today\'s wrong-code words', async () => {
    let fail: (e: unknown) => void = () => undefined;
    const r = rig({ answer: () => new Promise<string>((_ok, no) => (fail = no)) });
    r.h.script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    r.h.script('/contact/resend', engineSend('pending', '2026-11-17T10:00:30.000Z'));
    await r.h.send();
    const release = r.h.hold('/contact/resend');
    const resend = r.h.driver.resend();
    const checked = r.check({ challengeId: 'chal_1', code: '123456', codeLength: 6, locked: false });
    release();
    await resend;
    fail(wrong(2));
    await checked;
    expect(r.entry()).toMatchObject({ usedUp: false, attemptsLeft: 2 });
    expect(r.entry().error).not.toBe('This code is no longer valid. Request a new one.');
  });

  it('reads the mode when the answer lands: a resend 404 that turned the step legacy wins', async () => {
    let engine = true;
    const r = rig({
      engineMode: () => engine,
      answer: async () => {
        engine = false;
        return Promise.reject(wrong(0));
      },
    });
    await r.check({ challengeId: 'chal_1', code: '123456', codeLength: 6, locked: false });
    expect(r.entry().usedUp).toBe(true);
  });

  it('skips a short code, a locked field and a missing challenge', async () => {
    const r = rig();
    await r.check({ challengeId: 'chal_1', code: '12345', codeLength: 6, locked: false });
    await r.check({ challengeId: 'chal_1', code: '123456', codeLength: 6, locked: true });
    await r.check({ challengeId: null, code: '123456', codeLength: 6, locked: false });
    expect(r.checks).toEqual([]);
    expect(r.outcomes).toEqual([]);
  });

  it('reports one outcome per check that ran: verified, session ended, answered', async () => {
    const ok = rig();
    await ok.check({ challengeId: 'chal_1', code: '123456', codeLength: 6, locked: false });
    expect([ok.outcomes, ok.verified]).toEqual([['verified'], ['proof_1']]);
    const ended = rig({ answer: async () => Promise.reject(new Error('declined')), endsSession: () => true });
    await ended.check({ challengeId: 'chal_1', code: '123456', codeLength: 6, locked: false });
    expect(ended.outcomes).toEqual(['sessionEnded']);
    const lost = rig({ answer: async () => Promise.reject(new TypeError('Network request failed')) });
    await lost.check({ challengeId: 'chal_1', code: '123456', codeLength: 6, locked: false });
    expect(lost.outcomes).toEqual(['answered']);
    expect(lost.entry().error).toBe('Network error. Check your connection and try again.');
  });
});

describe('primaryAction', () => {
  const cases: Array<[Parameters<typeof primaryAction>[0], ReturnType<typeof primaryAction>]> = [
    [{ challengeId: null, engineMode: false, usedUp: false, primary: 'send' }, 'send'],
    [{ challengeId: 'c', engineMode: false, usedUp: false, primary: 'verify' }, 'check'],
    [{ challengeId: 'c', engineMode: false, usedUp: true, primary: 'verify' }, 'send'],
    [{ challengeId: 'c', engineMode: true, usedUp: true, primary: 'verify' }, 'check'],
    [{ challengeId: 'c', engineMode: true, usedUp: false, primary: 'resendNew' }, 'resend'],
    [{ challengeId: 'c', engineMode: true, usedUp: false, primary: 'sendNew' }, 'send'],
  ];
  it.each(cases)('%j runs %s', (input, action) => {
    expect(primaryAction(input)).toBe(action);
  });
});
