import { createEngineAnnouncements } from '../lib/contact-engine-announcements';
import type { EngineView } from '../lib/contact-engine-view';
import { createHarness, engineSend, type Harness } from './helpers/engineHarness';

// ─── What the engine panel says on its own (round 4: A11Y-01, A11Y-03) ───────
//
// Decision 4: when a wait ends in a ready control, the ready text names the
// control on screen: "You can send a new code now." under the "Send a new
// code" primary (U1 to U2), else "You can resend the code now.". Decision 6:
// the limit, paused and budget notes (R10, R11, R14b) are said once when they
// appear, through the polite path: on iOS the announce call (these keys), on
// Android the note's own polite live region (so nothing here). A rebuild
// with the same view says nothing. The hook (screens/useContactEngine.ts)
// speaks exactly what `createEngineAnnouncements` returns.

const START = Date.parse('2026-11-17T10:00:00.000Z');

async function sentAccepted(resendAt: string): Promise<Harness> {
  const h = createHarness();
  h.script('/contact/send', engineSend('accepted', resendAt));
  await h.send();
  return h;
}

describe('the ready text (decision 4, A11Y-01)', () => {
  it('U1 to U2: under the "Send a new code" primary it says "send a new code", once', async () => {
    const h = await sentAccepted('2026-11-17T10:00:30.000Z');
    const hear = createEngineAnnouncements('ios');
    h.driver.codeUsedUp(1); // a check of code 1 answered used up
    const u1: EngineView = h.driver.view(START);
    expect(u1).toMatchObject({ resend: 'countdown', primary: 'resendNew' });
    expect(hear(u1)).toEqual([]);
    const u2 = h.driver.view(START + 30_000);
    expect(u2).toMatchObject({ resend: 'ready', primary: 'resendNew' });
    expect(hear(u2)).toEqual(['contact.delivery.sendNewReady']);
    expect(hear(u2)).toEqual([]); // a rebuild
  });

  it('with Verify as the primary it says "resend the code", on Android too', async () => {
    const h = await sentAccepted('2026-11-17T10:00:30.000Z');
    const hear = createEngineAnnouncements('android');
    expect(hear(h.driver.view(START))).toEqual([]);
    expect(hear(h.driver.view(START + 30_000))).toEqual(['contact.delivery.resendReady']);
  });

  it('says nothing when the control was never waiting', async () => {
    const h = await sentAccepted('2026-11-17T09:59:00.000Z');
    expect(createEngineAnnouncements('ios')(h.driver.view(START))).toEqual([]);
  });
});

describe('the notes (decision 6, A11Y-03)', () => {
  const cases = [
    ['R10 resend_limit_reached', { error: 'resend_limit_reached' }, 'contact.delivery.resendLimit'],
    ['R11 resend_paused', { error: 'resend_paused' }, 'contact.delivery.resendPaused'],
    ['R14b budget_exhausted', { error: 'send_rate_limited', reason: 'budget_exhausted' }, 'contact.delivery.resendPaused'],
  ] as const;

  it.each(cases)('%s: said once on iOS when it appears, never again on a rebuild', async (_n, body, key) => {
    const h = await sentAccepted('2026-11-17T09:59:00.000Z');
    const hear = createEngineAnnouncements('ios');
    expect(hear(h.driver.view())).toEqual([]);
    h.script('/contact/resend', { status: 429, body });
    await h.driver.resend();
    expect(h.driver.view().resendNoteKey).toBe(key);
    expect(hear(h.driver.view())).toEqual([key]);
    expect(hear(h.driver.view())).toEqual([]);
    expect(h.alerts.at(-1)).toBeNull(); // never the alert slot
  });

  it.each(cases)('%s: Android leaves it to the note\'s polite live region', async (_n, body) => {
    const h = await sentAccepted('2026-11-17T09:59:00.000Z');
    const hear = createEngineAnnouncements('android');
    hear(h.driver.view());
    h.script('/contact/resend', { status: 429, body });
    await h.driver.resend();
    expect(hear(h.driver.view())).toEqual([]);
  });

  it('a different note is said again; the same one back after none is said again', () => {
    const hear = createEngineAnnouncements('ios');
    const v = (resendNoteKey: string | null) => ({ resend: 'hidden', primary: 'verify', resendNoteKey }) as EngineView;
    expect([hear(v('contact.delivery.resendLimit')), hear(v('contact.delivery.resendPaused'))]).toEqual([
      ['contact.delivery.resendLimit'],
      ['contact.delivery.resendPaused'],
    ]);
    expect([hear(v(null)), hear(v('contact.delivery.resendPaused'))]).toEqual([[], ['contact.delivery.resendPaused']]);
  });
});
