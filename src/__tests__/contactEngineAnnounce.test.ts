import { defaultText } from '../i18n/translate';
import { SEND_NEW_CODE_LABEL } from '../lib/contact-code-state';
import { waitingName } from '../lib/contact-engine-copy';
import { createFakeClock } from './helpers/fakeTimers';
import { createHarness, engineSend } from './helpers/engineHarness';

// ─── What a screen reader hears, round 3 (M5R2-03, M5R2-04, M5R2-08, M5R2-09) ─
//
// M5R2-03: a new code is announced even when its status word is the same, so
//   the announcement is keyed on the pair `${codeEpoch}:${statusKey}`.
// M5R2-09: a live region is filled 150 ms after it mounts (STATUS_REGION_
//   SETTLE_MS, as web), and emptied and refilled the same way on a new code,
//   so TalkBack hears the words as a change, never as an insertion it skips.
// M5R2-04: a first-send refusal is spoken on iOS and Android.
// M5R2-08: a waiting control is named "{its visible label}, not available yet".

const mockAnnounce = jest.fn();
const mockPlatform = { OS: 'ios' };
jest.mock(
  'react-native',
  () => ({ AccessibilityInfo: { announceForAccessibility: (t: string) => mockAnnounce(t) }, Platform: mockPlatform })
);

// eslint-disable-next-line @typescript-eslint/no-require-imports
const announce = require('../screens/contactAnnounce') as typeof import('../screens/contactAnnounce');
const { STATUS_REGION_SETTLE_MS, createAnnouncer, createIosAnnouncer, createSettledFill, statusAnnounceKey } = announce;

beforeEach(() => {
  mockAnnounce.mockClear();
  mockPlatform.OS = 'ios';
});

describe('a new code with the same status (M5R2-03)', () => {
  it('a line, then a resend 200 with the same line, is announced twice; a rebuild is not', async () => {
    // The happy path has no line (owner, 2026-12-10), so this uses one that still shows.
    const h = createHarness();
    h.script('/contact/send', engineSend('unknown', '2026-11-17T09:59:00.000Z'));
    h.script('/contact/resend', engineSend('unknown', '2026-11-17T10:00:30.000Z'));
    const say = createIosAnnouncer();
    const hear = () => {
      const view = h.driver.view();
      say(statusAnnounceKey(h.driver.state().codeEpoch, view.statusKey), view.statusKey && defaultText(view.statusKey));
    };
    await h.send();
    hear();
    hear(); // a rebuild
    await h.driver.resend();
    hear();
    expect(mockAnnounce.mock.calls).toEqual([['Your code may still arrive. Enter it when it does, or resend the code.'], ['Your code may still arrive. Enter it when it does, or resend the code.']]);
  });

  it('keeps no status as no key', () => {
    expect(statusAnnounceKey(3, null)).toBeNull();
    expect(statusAnnounceKey(3, 'contact.delivery.expired')).toBe('3:contact.delivery.expired');
  });
});

describe('the 150 ms settle (M5R2-09)', () => {
  // The fill reports the key it settled for; the region shows its words only
  // while that is the key it renders now, so a new code blanks it in the very
  // render that carries the new epoch, never one commit later.
  const rig = () => {
    const clock = createFakeClock(0);
    const settled: unknown[] = [];
    const fill = createSettledFill(clock.timers, (key) => settled.push(key));
    const filledFor = (key: unknown) => settled.length > 0 && settled.at(-1) === key;
    return { clock, settled, fill, filledFor };
  };

  it('is the web constant', () => {
    expect(STATUS_REGION_SETTLE_MS).toBe(150);
  });

  it('mounts empty and fills after 150 ms, not before', async () => {
    const { clock, fill, filledFor } = rig();
    fill.key(1);
    await clock.advanceBy(STATUS_REGION_SETTLE_MS - 1);
    expect(filledFor(1)).toBe(false);
    await clock.advanceBy(1);
    expect(filledFor(1)).toBe(true);
  });

  it('is empty at once for a new code, and refilled after the settle; the same key does nothing', async () => {
    const { clock, settled, fill, filledFor } = rig();
    fill.key(1);
    await clock.advanceBy(200);
    fill.key(1);
    expect(filledFor(2)).toBe(false); // the render with epoch 2 already reads empty
    fill.key(2);
    await clock.advanceBy(STATUS_REGION_SETTLE_MS - 1);
    expect(filledFor(2)).toBe(false);
    await clock.advanceBy(1);
    expect(filledFor(2)).toBe(true);
    expect(settled).toEqual([1, 2]);
  });

  it('a strict-mode remount (dispose, then the same key) still fills', async () => {
    const { clock, fill, filledFor } = rig();
    fill.key(1);
    fill.dispose();
    fill.key(1);
    await clock.advanceBy(STATUS_REGION_SETTLE_MS);
    expect(filledFor(1)).toBe(true);
    fill.dispose();
    expect(clock.pending()).toBe(0);
  });
});

describe('first-send refusals (M5R2-04)', () => {
  it('are spoken on Android as well as iOS where no live region holds them', () => {
    mockPlatform.OS = 'android';
    const say = createAnnouncer(['ios', 'android']);
    say('Too many codes requested.', 'Too many codes requested.');
    expect(mockAnnounce).toHaveBeenCalledTimes(1);
    createIosAnnouncer()('x', 'x');
    expect(mockAnnounce).toHaveBeenCalledTimes(1);
  });
});

describe('waiting names (M5R2-08)', () => {
  it('start with the visible label', () => {
    expect(waitingName(defaultText('contact.code.resend'), defaultText)).toBe('Resend code, not available yet');
    expect(waitingName(SEND_NEW_CODE_LABEL, defaultText)).toBe('Send a new code, not available yet');
    expect(waitingName('Send again', defaultText)).toBe('Send again, not available yet');
  });

  it('the two fixed names are gone from the catalogue', () => {
    expect(defaultText('contact.delivery.resendWaitA11y')).toBe('contact.delivery.resendWaitA11y');
    expect(defaultText('contact.code.sendNewWaitA11y')).toBe('contact.code.sendNewWaitA11y');
  });
});
