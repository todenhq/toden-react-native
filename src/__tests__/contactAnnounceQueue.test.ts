// ─── Announcements queue, never cut each other off (review M5R3-A11Y-06) ─────
//
// On iOS the status line and the engine alert each announce from their own
// effect in the same commit, and a second plain announcement interrupts the
// first. Every engine-panel announcement now goes through `speak`, which asks
// iOS to queue it behind speech already playing, so R13's status and alert
// are both heard. Where the queued call is missing it falls back to the plain
// one.

const mockCalls: Array<[string, string, unknown?]> = [];
const mockInfo: Record<string, unknown> = {};
const mockPlatform = { OS: 'ios' };
jest.mock('react-native', () => ({ AccessibilityInfo: mockInfo, Platform: mockPlatform })
);

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createIosAnnouncer, speak } = require('../screens/contactAnnounce') as typeof import('../screens/contactAnnounce');

const STATUS = 'We could not send the code. Resend the code to try again.';
const ALERT = 'We could not send the code. Please try again.';

beforeEach(() => {
  mockCalls.length = 0;
  mockInfo.announceForAccessibility = (t: string) => mockCalls.push(['plain', t]);
  mockInfo.announceForAccessibilityWithOptions = (t: string, o: unknown) => mockCalls.push(['queued', t, o]);
});

describe('speak', () => {
  it('queues behind speech in progress', () => {
    speak(STATUS);
    expect(mockCalls).toEqual([['queued', STATUS, { queue: true }]]);
  });

  it('falls back to the plain call when the queued one is missing', () => {
    delete mockInfo.announceForAccessibilityWithOptions;
    speak(STATUS);
    expect(mockCalls).toEqual([['plain', STATUS]]);
  });
});

describe('R13 on iOS: a status and an alert in one commit', () => {
  it('are both queued, the status first, so neither cuts the other off', () => {
    const status = createIosAnnouncer();
    const alert = createIosAnnouncer();
    status('2:contact.delivery.failed', STATUS);
    alert(ALERT, ALERT);
    expect(mockCalls).toEqual([
      ['queued', STATUS, { queue: true }],
      ['queued', ALERT, { queue: true }],
    ]);
  });
});
