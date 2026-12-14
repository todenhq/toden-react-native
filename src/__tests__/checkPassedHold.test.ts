import { readFileSync } from 'fs';
import { join } from 'path';

import { inSentence } from '../components/readyPrimerContent';
import { defaultText } from '../i18n/translate';
import { afterCheckPassedHold, CHECK_PASSED_HOLD_MS } from '../lib/check-passed-hold';

const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');

// ─── A passed check shows its tick before the flow moves on ─────────────────
//
// "Checking your {document}" and "Checking your selfie" used to cut to the next
// step the moment the check said yes. A pass now turns the loader into the
// tick a taken selfie shows, holds it, then moves on; a failed check keeps the
// review. Mirrors the web SDK's check-passed-hold.test.tsx.

describe('the passed check hold', () => {
  afterEach(() => jest.useRealTimers());

  it('holds the tick long enough for the person to take in the pass', () => {
    expect(CHECK_PASSED_HOLD_MS).toBe(1600);
  });

  it('moves on only once the hold is over', () => {
    jest.useFakeTimers();
    const next = jest.fn();
    afterCheckPassedHold(next);
    jest.advanceTimersByTime(CHECK_PASSED_HOLD_MS - 1);
    expect(next).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('does not move on when the step goes away in the middle of the hold', () => {
    jest.useFakeTimers();
    const next = jest.fn();
    const cancel = afterCheckPassedHold(next);
    cancel();
    jest.advanceTimersByTime(CHECK_PASSED_HOLD_MS * 2);
    expect(next).not.toHaveBeenCalled();
  });
});

describe('the tick', () => {
  const mark = read('components/CheckPassedMark.tsx');
  const tick = read('components/viewfinder/CapturedTick.tsx');

  it('is the badge a taken selfie shows, with the same pop', () => {
    expect(mark).toContain("from './viewfinder/CapturedTick'");
    expect(mark).toContain('useCapturedTickPop()');
    expect(mark).toContain('<CapturedTickBadge shown={shown} reduceMotion={reduceMotion} />');
    expect(mark).not.toMatch(/strokeDash/);
  });

  it('is a 72pt solid success circle with a white 36pt tick', () => {
    expect(tick).toContain('export const CAPTURED_TICK_BADGE = 72;');
    expect(tick).toContain('backgroundColor: colors.success,');
    // 72 by default (88 on a finished screen's success), the tick half of it.
    expect(tick).toContain('size = CAPTURED_TICK_BADGE,');
    expect(tick).toContain('<Svg width={size / 2} height={size / 2} viewBox="0 0 24 24">');
    expect(tick).toContain('d="M5 13l4 4L19 7" fill="none" stroke="#FFFFFF" strokeWidth={3}');
  });

  it('pops in from 0.6, and only fades in under reduced motion', () => {
    expect(tick).toMatch(/reduceMotion\s*\? Animated\.timing\(shown, \{ toValue: 1, duration: 120/);
    expect(tick).toContain("transform: reduceMotion ? [] : [{ scale: shown.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }]");
  });

  it('is announced with the existing "Done"', () => {
    expect(mark).toContain("t('common.done')");
    expect(mark).toContain('accessibilityLiveRegion="polite"');
    expect(mark).toContain('AccessibilityInfo.announceForAccessibility(done)');
  });

  it('replaces the loader in the same fixed box, so nothing moves', () => {
    const waiting = read('screens/SubmittedWaiting.tsx');
    expect(waiting).toContain('const MARK_BOX = 80;');
    expect(waiting).toContain(
      "<View style={{ width: MARK_BOX, height: MARK_BOX, alignItems: 'center', justifyContent: 'center' }}>",
    );
    expect(waiting).toContain('{passed ? <CheckPassedMark /> : <UiPulseLoader size={MARK_BOX} />}');
  });
});

// Once the check passes the words say so too, not only the tick (user, 2026-12-11).
describe('the words once the check passed', () => {
  it('say the document looks good, naming it as the checking title does', () => {
    expect(defaultText('uploadDocument.handover.passedTitle', { document: inSentence('Passport') })).toBe(
      'Your passport looks good',
    );
    expect(defaultText('uploadDocument.handover.passedDescription')).toBe('Your photos are uploaded and checked.');
    const handover = read('screens/document/DocumentHandover.tsx');
    expect(handover).toMatch(
      /if \(passed\) \{\s*return \(\s*<SubmittedWaiting\s*title=\{t\('uploadDocument\.handover\.passedTitle', \{\s*document: inSentence\(documentName \?\? t\('idType\.name\.document'\)\),\s*\}\)\}\s*description=\{t\('uploadDocument\.handover\.passedDescription'\)\}\s*passed\s*\/>/,
    );
  });

  it('say the selfie looks good', () => {
    expect(defaultText('presence.check.passedTitle')).toBe('Your selfie looks good');
    expect(defaultText('presence.check.passedDescription')).toBe('Your selfie is uploaded and checked.');
    const checking = read('screens/liveness/SelfieChecking.tsx');
    expect(checking).toMatch(
      /if \(passed\) \{\s*return \(\s*<SubmittedWaiting\s*title=\{t\('presence\.check\.passedTitle'\)\}\s*description=\{t\('presence\.check\.passedDescription'\)\}\s*passed\s*\/>/,
    );
  });

  it('keep the checking words while the check runs', () => {
    expect(defaultText('uploadDocument.handover.title', { document: inSentence('Passport') })).toBe(
      'Checking your passport',
    );
    expect(defaultText('uploadDocument.handover.description')).toBe('This only takes a moment.');
    expect(defaultText('presence.check.handoverTitle')).toBe('Checking your selfie');
  });
});

describe('the steps that hold', () => {
  it('holds the document handover on a pass, and the review Continue goes at once', () => {
    const step = read('screens/DocumentCaptureStep.tsx');
    expect(step).toContain('if (handingOver) checkPassed.pass(advance);');
    expect(step).toContain('passed={checkPassed.passed}');
    expect(read('screens/document/DocumentHandover.tsx')).toContain('passed={passed}');
  });

  it('holds a fresh selfie on a pass, and a restored one moves on at once', () => {
    const step = read('screens/LivenessStep.tsx');
    expect(step).toContain('holdPassed: !!selfieUri');
    expect(step).toContain('passed={selfiePassed}');
    // The checking screen stays up through the hold rather than flashing the hand-over.
    expect(step).toMatch(/checkPending \|\| selfieCheck === 'idle' \|\| selfiePassed/);
    expect(read('screens/liveness/SelfieChecking.tsx')).toContain('passed={passed}');
  });
});
