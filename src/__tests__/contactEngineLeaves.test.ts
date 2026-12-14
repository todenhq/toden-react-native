import type { ChallengePoller } from '../lib/challenge-poller';
import { createEngineLeaves } from '../lib/contact-engine-leaves';
import { INITIAL_ENGINE_STATE, type EngineState } from '../lib/contact-engine-model';
import { createHarness, engineSend } from './helpers/engineHarness';

// ─── The status poll across dispose and resume, round 8 ──────────────────────
//
// A status call out at the disposal is dropped even after a resume (QA7-01)
// and counts as a used poll (QA7-03), with one extra call on the resume when
// it was the last one (round 9, QA8-01); resume restarts the poll only while
// the state still wants it (QA7-02, QA8-03); a second dispose keeps the first
// one's restart (QA7-05).

const LATER = '2026-11-17T10:00:30.000Z';
const polls = (calls: Array<{ path: string }>) => calls.filter((c) => c.path === '/contact/challenges').length;

describe('a status call out at the disposal (QA7-01)', () => {
  it('answering after the resumed chain said accepted changes nothing, and no more polls run', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('pending', LATER));
    h.script('/contact/challenges', engineSend('accepted', LATER), engineSend('pending', LATER));
    await h.send();
    const releaseA = h.hold('/contact/challenges');
    await h.clock.advanceBy(3000); // call A is out
    h.driver.dispose();
    h.driver.resume();
    const releaseB = h.hold('/contact/challenges');
    await h.clock.advanceBy(3000); // call B is out
    releaseB(); // B takes the first reply: accepted
    await h.clock.advanceBy(0);
    expect(h.driver.view().delivery).toBe('accepted');
    releaseA(); // A takes the next: pending
    await h.clock.advanceBy(0);
    expect(h.driver.view().delivery).toBe('accepted');
    expect([h.driver.view().resend === 'busy', h.driver.busy()]).toEqual([false, false]);
    await h.clock.advanceBy(600_000);
    expect(polls(h.calls)).toBe(2);
  });
});

describe('the cap per code across disposals (QA7-03)', () => {
  it('50 disposals, each with a status call out, send 11 status calls in all (the cap and one extra)', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('pending', LATER));
    for (let i = 0; i < 200; i += 1) h.script('/contact/challenges', engineSend('pending', LATER));
    await h.send();
    for (let i = 0; i < 50; i += 1) {
      const release = h.hold('/contact/challenges');
      await h.clock.advanceBy(3000);
      h.driver.dispose();
      h.driver.resume();
      release();
      await h.clock.advanceBy(0);
    }
    await h.clock.advanceBy(600_000);
    expect(polls(h.calls)).toBe(11);
    expect(h.driver.view().delivery).toBe('unknown');
  });

  it('on RN a spent budget, its extra call used, reads unknown on the 0 ms timer after resume(), not inside it', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('pending', LATER));
    for (let i = 0; i < 20; i += 1) h.script('/contact/challenges', engineSend('pending', LATER));
    await h.send();
    for (let i = 0; i < 10; i += 1) {
      h.hold('/contact/challenges');
      await h.clock.advanceBy(3000);
      h.driver.dispose();
      if (i < 9) h.driver.resume();
    }
    h.driver.resume(); // the 10th call was dropped at the disposal: one more call (QA8-01)
    h.hold('/contact/challenges');
    await h.clock.advanceBy(3000);
    h.driver.dispose();
    h.driver.resume();
    expect(h.driver.view().delivery).toBe('pending');
    await h.clock.advanceBy(0);
    expect(h.driver.view().delivery).toBe('unknown');
    expect(polls(h.calls)).toBe(11);
  });
});

describe('resume restarts the poll only while the state wants it (QA7-02)', () => {
  // No driver route changes the state while disposed (a send answer is dropped), so the gate is pinned here.
  const running = (isRunning: () => boolean = () => true) => {
    const started: unknown[] = [];
    const poller: ChallengePoller = { start: (key) => void started.push(key), stop: () => undefined, running: isRunning };
    return { started, leaves: createEngineLeaves(poller) };
  };
  const pendingLine: EngineState = {
    ...INITIAL_ENGINE_STATE,
    mode: 'engine',
    challengeId: 'chal_1',
    delivery: { status: 'pending', sendCount: 1 } as EngineState['delivery'],
  };

  it.each([
    ['a pending line', pendingLine, 1],
    ['an unknown line', { ...pendingLine, delivery: { ...pendingLine.delivery!, status: 'unknown' } }, 1],
    ['a 409 send in progress on an accepted line', { ...pendingLine, inProgress: true, delivery: { ...pendingLine.delivery!, status: 'accepted' } }, 1],
    ['a spent poll (pollStopped)', { ...pendingLine, pollStopped: true }, 0],
    ['an accepted line', { ...pendingLine, delivery: { ...pendingLine.delivery!, status: 'accepted' } }, 0],
    ['legacy mode', { ...pendingLine, mode: 'legacy' }, 0],
  ] as Array<[string, EngineState, number]>)('%s', (_name, state, starts) => {
    const { started, leaves } = running();
    leaves.leave();
    leaves.back(state);
    expect(started).toHaveLength(starts);
  });

  it('no poll running at the disposal: resume starts nothing (QA8-03)', () => {
    const { started, leaves } = running(() => false);
    leaves.leave();
    leaves.back(pendingLine);
    expect(started).toEqual([]);
  });

  it('leave (running), back, leave (not running), back: the second back starts nothing (QA8-03)', () => {
    let isRunning = true;
    const { started, leaves } = running(() => isRunning);
    leaves.leave();
    leaves.back(pendingLine);
    expect(started).toHaveLength(1);
    isRunning = false;
    leaves.leave();
    leaves.back(pendingLine);
    expect(started).toHaveLength(1);
  });
});

describe('a second dispose keeps the restart (QA7-05)', () => {
  it('dispose, dispose, resume still polls the pending line', async () => {
    const h = createHarness();
    h.script('/contact/send', engineSend('pending', LATER));
    for (let i = 0; i < 20; i += 1) h.script('/contact/challenges', engineSend('pending', LATER));
    await h.send();
    h.driver.dispose();
    h.driver.dispose();
    h.driver.resume();
    await h.clock.advanceBy(4000);
    expect(polls(h.calls)).toBe(1);
  });
});
