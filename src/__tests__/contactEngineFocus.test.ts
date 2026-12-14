import { createHarness, engineSend } from './helpers/engineHarness';

// ─── Where focus goes on the engine panel (review A11, design M5 5.4) ─────────
//
// React Native focuses by remount: the code field is keyed
// `${challengeId}/${codeEpoch}` and autofocuses on mount, while the panel
// around it (and its live regions) stays (ContactVerificationStep). So focus
// follows the epoch. It must move to an empty field for each new code (a
// resend 200, a new challenge) and never move on an answer that sent nothing
// new (a status poll, a send Core replayed, a refusal), or a screen-reader
// user is pulled off the control they are on.

const fieldKey = (h: ReturnType<typeof createHarness>) => `${h.driver.view().challengeId}/${h.driver.state().codeEpoch}`;

describe('the code field remounts (and takes focus) only for a new code', () => {
  it('moves on a resend 200 and on a new challenge', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('failed', '2026-11-17T09:59:00.000Z'), engineSend('accepted', null, 'chal_2'));
    h.script('/contact/resend', engineSend('accepted', '2026-11-17T09:59:30.000Z'));
    await h.send();
    const first = fieldKey(h);
    await h.driver.resend();
    const resent = fieldKey(h);
    expect(resent).not.toBe(first);
    expect(resent.startsWith('chal_1/')).toBe(true);
    await h.send(); // the other-channel link: Core opened a new challenge
    expect(fieldKey(h).startsWith('chal_2/')).toBe(true);
    expect(h.clears).toBe(3);
  });

  it('stays on a status answer, a replayed send and a refusal', async () => {
    const h = createHarness();
    const pending = engineSend('pending', '2026-11-17T09:59:00.000Z');
    h.script('/contact/send', pending, engineSend('accepted', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/challenges', engineSend('pending', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/resend', { status: 503, body: { error: 'engine_unavailable' }, headers: { 'retry-after': '5' } });
    await h.send();
    const key = fieldKey(h);
    await h.clock.advanceBy(3000); // a status poll
    expect(fieldKey(h)).toBe(key);
    await h.send(); // replayed by Core: same challenge, nothing new sent
    expect(fieldKey(h)).toBe(key);
    await h.driver.resend(); // refused: keep the field and what was typed
    expect(fieldKey(h)).toBe(key);
    expect(h.clears).toBe(1);
  });
});
