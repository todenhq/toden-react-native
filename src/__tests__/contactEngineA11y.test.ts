import { defaultText } from '../i18n/translate';

// ─── What a screen reader hears on the engine panel (review A1, A2, A4) ──────
//
// jest here has no renderer, so the announcement rules live in a plain
// function (screens/contactAnnounce.ts) driven with `react-native` mocked. A1: on iOS (no live regions) an engine
// error is spoken through `announceForAccessibility`, as the status line and
// the liveness pill are; Android keeps the assertive region. A2: the regions
// stay mounted with the panel and start empty, so the first status or error
// reaches TalkBack as a change, not as an insertion it skips. A4: the waiting
// "Send a new code" primary keeps its visible words in its name. Round 3
// moved most source pins to rendered checks (contactEngineRegions,
// contactEngineControls, contactEngineAnnounce).

const mockAnnounce = jest.fn();
const mockPlatform = { OS: 'ios' };
jest.mock(
  'react-native',
  () => ({ AccessibilityInfo: { announceForAccessibility: (t: string) => mockAnnounce(t) }, Platform: mockPlatform })
);

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createIosAnnouncer } = require('../screens/contactAnnounce') as typeof import('../screens/contactAnnounce');

const UNAVAILABLE = 'Phone codes are briefly unavailable. Try again in a moment.';

beforeEach(() => {
  mockAnnounce.mockClear();
  mockPlatform.OS = 'ios';
});

describe('engine error announcements (A1)', () => {
  it('speaks each new error on iOS, once', () => {
    const say = createIosAnnouncer();
    say(UNAVAILABLE, UNAVAILABLE);
    say(UNAVAILABLE, UNAVAILABLE); // a re-render, or strict mode running the effect twice
    expect(mockAnnounce.mock.calls).toEqual([[UNAVAILABLE]]);
  });

  it('speaks the same error again after it was cleared (a second refused tap)', () => {
    const say = createIosAnnouncer();
    say(UNAVAILABLE, UNAVAILABLE);
    say(null, null); // the tap clears the alert
    say(UNAVAILABLE, UNAVAILABLE);
    expect(mockAnnounce).toHaveBeenCalledTimes(2);
  });

  it('says nothing on Android, where the assertive live region speaks', () => {
    mockPlatform.OS = 'android';
    const say = createIosAnnouncer();
    say(UNAVAILABLE, UNAVAILABLE);
    expect(mockAnnounce).not.toHaveBeenCalled();
  });

  // The alert's region, its fill and its announcement are rendered in
  // contactEngineRegions.test.ts; ContactCodeStep mounting it in engine mode
  // in contactEngineControls.test.ts.
});

describe('delivery status announcements (A2)', () => {
  it('speaks a status once per change of status on iOS, never on a rebuild', () => {
    const say = createIosAnnouncer();
    say('contact.delivery.unknown', 'Your code may still arrive.');
    say('contact.delivery.unknown', 'Your code may still arrive.');
    say('contact.delivery.expired', 'This code has expired. Send a new one.');
    expect(mockAnnounce.mock.calls).toEqual([['Your code may still arrive.'], ['This code has expired. Send a new one.']]);
  });

  // The engine panel stays mounted across a resent code and only the field
  // remounts: `codePanelKeys` in contactCodeFlow.test.ts. The waiting "Send a
  // new code" primary's words and name: contactEngineLabels.test.ts.
});
