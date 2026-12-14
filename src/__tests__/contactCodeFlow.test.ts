import { VerificationApiError } from '../services/api';
import { CODE_USED_UP_MESSAGE } from '../services/contactErrors';
import { defaultText } from '../i18n/translate';
import { INITIAL_CODE_ENTRY, codeEntryReducer, type CodeEntryEvent, type CodeEntryState } from '../lib/contact-code-state';
import { bindEngine } from '../lib/contact-engine-binding';
import { codeActions, codePanelKeys, sendActions } from '../lib/contact-code-flow';
import { createStepGate } from '../lib/contact-step-gate';
import { createHarness, engineSend, legacySend } from './helpers/engineHarness';

// ─── The contact step's wiring, as plain code (review M5-QA3-02, decision 7) ─
//
// screens/useContactCodeFlow.ts hands whole objects (the gate, the engine
// binding, the code entry, the dispatch) to these factories and keeps no
// per-field lambdas of its own, so every mutant QA3-02 listed lands in code
// this file runs: the engine's own send through the gate's `run` (R22), the
// legacy used-up flag reaching the lock (R7b), the check (R7c) and the
// primary (R16), engine mode read when a check lands (R4b) and the binding's
// `codeUsedUp` (R4c).

const wrong = (attemptsRemaining: number) =>
  new VerificationApiError('That code is not correct.', 400, 'invalid_code', { error: 'invalid_code', attemptsRemaining });
const paths = (calls: Array<{ path: string }>) => calls.map((c) => c.path);

function rig(entryAt: Partial<CodeEntryState> = {}, answer: () => Promise<string> = async () => Promise.reject(wrong(0))) {
  const h = createHarness();
  const gate = createStepGate({ onBusy: () => undefined, engineBusy: () => h.driver.busy() });
  let entry: CodeEntryState = { ...INITIAL_CODE_ENTRY, ...entryAt };
  const sent: string[] = [];
  const actions = () =>
    codeActions({
      gate,
      engine: bindEngine(h.driver),
      entry,
      configuredLength: 6,
      request: async (id, code) => {
        h.calls.push({ path: '/contact/check', body: { id, code } });
        return answer();
      },
      verified: () => undefined,
      endsSession: () => false,
      dispatch: (event: CodeEntryEvent) => (entry = codeEntryReducer(entry, event)),
      t: defaultText,
      send: async () => void sent.push('send'),
    });
  return { h, gate, actions, sent, entry: () => entry };
}

describe('sendActions', () => {
  it('runs the engine\'s own send while a check is out, where a tap is refused (mutant R22)', async () => {
    const gate = createStepGate({ onBusy: () => undefined, engineBusy: () => false });
    const sendNow = jest.fn(async () => undefined);
    const actions = sendActions(gate, sendNow);
    let finish: () => void = () => undefined;
    const checking = gate.check(() => new Promise<void>((done) => (finish = done)));
    await actions.send();
    expect(sendNow).not.toHaveBeenCalled();
    actions.sendAgain();
    expect(sendNow).toHaveBeenCalledTimes(1);
    finish();
    await checking;
  });

  it('a tap with nothing out sends over the channel asked for', async () => {
    const sendNow = jest.fn(async () => undefined);
    await sendActions(createStepGate({ onBusy: () => undefined, engineBusy: () => false }), sendNow).send('whatsapp');
    expect(sendNow).toHaveBeenCalledWith('whatsapp');
  });
});

describe('codeActions', () => {
  it('legacy: the used-up flag locks the field, the check posts nothing (mutants R7b, R7c)', async () => {
    const r = rig({ usedUp: true, code: '123456' });
    r.h.script('/contact/send', legacySend());
    await r.h.send();
    expect(r.actions().locked).toBe(true);
    await r.actions().check('123456');
    expect(paths(r.h.calls)).toEqual(['/contact/send']);
  });

  it('legacy: a used-up primary sends a new code instead of checking (mutant R16)', async () => {
    const r = rig({ usedUp: true, code: '123456' });
    r.h.script('/contact/send', legacySend());
    await r.h.send();
    r.actions().primary();
    expect(r.sent).toEqual(['send']);
    expect(paths(r.h.calls)).toEqual(['/contact/send']);
  });

  it('legacy: a check that answers used up reaches the lock', async () => {
    const r = rig();
    r.h.script('/contact/send', legacySend());
    await r.h.send();
    await r.actions().check('123456');
    expect(r.entry()).toMatchObject({ usedUp: true, error: CODE_USED_UP_MESSAGE });
    expect(r.actions().locked).toBe(true);
  });

  it('engine mode: a used-up answer locks through the engine binding (mutants R4b, R4c)', async () => {
    const r = rig();
    r.h.script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    await r.h.send();
    expect(r.actions()).toMatchObject({ engineMode: true, locked: false, codeLength: 6 });
    await r.actions().check('123456');
    expect(r.h.driver.view()).toMatchObject({ primary: 'resendNew', codeField: 'disabled' });
    expect(r.actions().locked).toBe(true);
    await r.actions().check('123456');
    expect(paths(r.h.calls).filter((p) => p === '/contact/check')).toHaveLength(1);
  });

  it('engine mode: the resendNew primary runs the resend tap', async () => {
    const r = rig();
    r.h.script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    r.h.script('/contact/resend', engineSend('accepted', '2026-11-17T10:00:30.000Z'));
    await r.h.send();
    await r.actions().check('123456');
    r.actions().primary();
    await r.h.settle();
    expect(paths(r.h.calls)).toEqual(['/contact/send', '/contact/check', '/contact/resend']);
  });

  it('engine mode: a Verify primary checks the typed code', async () => {
    const r = rig({ code: '654321' }, async () => 'proof_1');
    r.h.script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    await r.h.send();
    r.actions().primary();
    await r.h.settle();
    expect(r.h.calls.at(-1)).toEqual({ path: '/contact/check', body: { id: 'chal_1', code: '654321' } });
  });
});

describe('bindEngine', () => {
  it('reads the driver live, not at bind time', async () => {
    const h = createHarness();
    const binding = bindEngine(h.driver);
    expect([binding.isEngineMode(), binding.liveCodeEpoch()]).toEqual([false, 0]);
    h.script('/contact/send', engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    await h.send();
    expect([binding.isEngineMode(), binding.liveCodeEpoch()]).toEqual([true, 1]);
    expect([binding.isStaleCheck(0), binding.isStaleCheck(1)]).toEqual([true, false]);
    binding.codeUsedUp(0); // stale: ignored by the reducer too
    expect(h.driver.view().codeField).toBe('enabled');
    binding.codeUsedUp(1);
    expect(h.driver.view().codeField).toBe('disabled');
  });
});

describe('codePanelKeys (QA3-06)', () => {
  it('legacy keys the panel and field on the challenge, as 4.5.0', () => {
    expect(codePanelKeys({ engineMode: false, challengeId: 'chal_1', codeEpoch: 3, fieldFocus: 0 })).toEqual({ panel: 'chal_1', field: 'chal_1' });
  });

  it('engine mode keeps the panel and remounts the field per code and per hand-off', () => {
    expect(codePanelKeys({ engineMode: true, challengeId: 'chal_1', codeEpoch: 3, fieldFocus: 0 })).toEqual({ panel: 'engine', field: 'chal_1/3' });
    expect(codePanelKeys({ engineMode: true, challengeId: 'chal_1', codeEpoch: 3, fieldFocus: 2 })).toEqual({ panel: 'engine', field: 'chal_1/3#2' });
  });
});
