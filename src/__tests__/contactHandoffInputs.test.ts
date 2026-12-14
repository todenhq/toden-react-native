import { contactHandoff, handoffInputs, isPrimaryUsable } from '../lib/contact-resend-focus';
import type { EngineView } from '../lib/contact-engine-view';

// ─── What the contact step hands the focus hand-off (round 6, QA5-03) ────────
//
// F6's wiring as plain values: whether the primary can take focus, and the
// inputs the step passes the hook. The step used to build these inline, where
// a constant `primaryUsable: true` passed every test.

const view = (over: Partial<EngineView>) => ({ resend: 'ready', primary: 'verify', resendNoteKey: null, codeField: 'enabled', ...over }) as EngineView;
const base = { engineMode: true, challengeId: 'chal_1', view: view({}), resendBusy: false, flowBusy: false, primaryDisabled: false };

describe('isPrimaryUsable', () => {
  it('is true only when the primary is neither loading nor disabled', () => {
    expect(isPrimaryUsable(false, false)).toBe(true);
    expect(isPrimaryUsable(true, false)).toBe(false);
    expect(isPrimaryUsable(false, true)).toBe(false);
    expect(isPrimaryUsable(true, true)).toBe(false);
  });
});

describe('handoffInputs', () => {
  it('a check out (primary loading) or a disabled primary is not usable', () => {
    expect(handoffInputs({ ...base, flowBusy: true }).primaryUsable).toBe(false);
    expect(handoffInputs({ ...base, primaryDisabled: true }).primaryUsable).toBe(false);
    expect(handoffInputs(base).primaryUsable).toBe(true);
  });

  it('passes the mode through, which decides the heading wrapper', () => {
    expect(handoffInputs(base).engineMode).toBe(true);
    expect(handoffInputs({ ...base, engineMode: false }).engineMode).toBe(false);
  });

  it('passes the busy flag and the code field through', () => {
    expect(handoffInputs({ ...base, resendBusy: true })).toMatchObject({ busy: true, codeField: 'enabled' });
    expect(handoffInputs({ ...base, view: view({ codeField: 'disabled' }) }).codeField).toBe('disabled');
  });

  it('the shape is the resend control in engine mode with a challenge, and none otherwise', () => {
    expect(handoffInputs({ ...base, view: view({ resend: 'countdown' }) }).shape).toBe('button');
    expect(handoffInputs({ ...base, view: view({ resend: 'countdown' }), engineMode: false }).shape).toBe('none');
    expect(handoffInputs({ ...base, view: view({ resend: 'countdown' }), challengeId: null }).shape).toBe('none');
  });
});

describe('contactHandoff, the step\'s own call (round 7, QA6-01)', () => {
  const flow = (over: { engineMode?: boolean; busy?: boolean; engineBusy?: boolean } = {}) => ({
    engineMode: over.engineMode ?? true,
    busy: over.busy ?? false,
    engine: { busy: over.engineBusy ?? false },
  });

  it('engine off hands off in legacy mode, so the title is no heading', () => {
    expect(contactHandoff(flow({ engineMode: false }), view({ resend: 'countdown' }), 'chal_1', false)).toMatchObject({ engineMode: false, shape: 'none' });
    expect(contactHandoff(flow(), view({}), 'chal_1', false).engineMode).toBe(true);
  });

  it('the step busy (a check out) makes the request busy and the primary unusable', () => {
    expect(contactHandoff(flow({ busy: true }), view({}), 'chal_1', false)).toMatchObject({ busy: true, primaryUsable: false });
  });

  it('the engine busy alone makes the request busy and leaves the primary usable', () => {
    expect(contactHandoff(flow({ engineBusy: true }), view({}), 'chal_1', false)).toMatchObject({ busy: true, primaryUsable: true });
  });

  it('a disabled primary is not usable; an enabled idle one is', () => {
    expect(contactHandoff(flow(), view({}), 'chal_1', true).primaryUsable).toBe(false);
    expect(contactHandoff(flow(), view({}), 'chal_1', false)).toMatchObject({ busy: false, primaryUsable: true });
  });

  it('engine on, a countdown and a challenge hand off the resend control, not none (round 8, QA7-04)', () => {
    expect(contactHandoff(flow(), view({ resend: 'countdown' }), 'chal_1', false).shape).toBe('button');
    expect(contactHandoff(flow(), view({ resend: 'countdown' }), null, false).shape).toBe('none');
  });
});
