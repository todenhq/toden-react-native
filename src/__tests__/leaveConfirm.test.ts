import { readFileSync } from 'fs';
import { join } from 'path';

import { LEAVE_TEXTS } from '../i18n/leave';
import { DEFAULT_TEXTS } from '../i18n/defaults';
import { CUSTOMISABLE_KEYS } from '../i18n/customisable';
import { defaultText } from '../i18n/translate';
import {
  asksBeforeLeaving,
  closeReasonFor,
  closeRequest,
  leaveDescriptionKey,
  leaveOnce,
  makeRequestClose,
  progressResumable,
  type BackResult,
  type CloseReason,
} from '../lib/leaveConfirm';
import type { VerificationStep } from '../types/config';
import { describeInMonorepo, readPackageFile } from './helpers/monorepo';

// ─── "Leave verification?" before the flow closes ───────────────────────────
//
// User request 2026-11-29: closing mid-verification asks first, in the house
// bottom sheet. Pinned on the pure decisions in lib/leaveConfirm.ts and on
// the source where each way of closing is one line nothing errors without.

const SRC = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

const MID_FLOW: VerificationStep[] = ['id-type', 'document-capture', 'liveness', 'address-collection', 'bank-account'];

describe('when closing asks first', () => {
  it.each(MID_FLOW)('asks mid-flow (%s)', (step) => {
    expect(asksBeforeLeaving({ step, ended: false })).toBe(true);
  });

  it('does not ask on the opening consent screen, before anything is entered', () => {
    expect(asksBeforeLeaving({ step: 'consent', ended: false })).toBe(false);
  });

  it('does not ask once submitted, nor on a screen that ends the flow', () => {
    expect(asksBeforeLeaving({ step: 'submitted', ended: false })).toBe(false);
    expect(asksBeforeLeaving({ step: 'liveness', ended: true })).toBe(false);
  });

  it('does not ask with disableClose', () => {
    expect(asksBeforeLeaving({ step: 'liveness', ended: false, disableClose: true })).toBe(false);
  });
});

describe('a request to close', () => {
  it('asks first mid-flow, and closes at once where there is nothing to ask', () => {
    expect(closeRequest({ closable: true, asks: true, asking: false })).toBe('ask');
    expect(closeRequest({ closable: true, asks: false, asking: false })).toBe('leave');
  });

  it('does nothing while the question is up, or when closing is off', () => {
    expect(closeRequest({ closable: true, asks: true, asking: true })).toBe('ignore');
    expect(closeRequest({ closable: false, asks: true, asking: false })).toBe('ignore');
  });

  it('Leave fires the close once, however quickly it is pressed again', () => {
    const close = jest.fn();
    const leave = leaveOnce(close);
    leave();
    leave();
    expect(close).toHaveBeenCalledTimes(1);
  });
});

describe('the flow Modal\'s onRequestClose', () => {
  /** The flow's handler, as VerificationFlow wires it (the rules, not the store). */
  function flow(opts: { canGoBack: boolean; asks: boolean; disableClose?: boolean }) {
    const ask = jest.fn();
    const back = jest.fn();
    const handler = (reason: CloseReason): BackResult => {
      if (reason !== 'dismiss' && opts.canGoBack) {
        back();
        return 'navigated';
      }
      if (opts.disableClose) return 'blocked';
      if (opts.asks) {
        ask();
        return 'blocked';
      }
      return 'close';
    };
    return { ask, back, backRef: { current: handler } };
  }

  it('Android back walks the flow back a step mid-flow', () => {
    const f = flow({ canGoBack: true, asks: true });
    const close = jest.fn();
    makeRequestClose(f.backRef, close, false, 'back')();
    expect(f.back).toHaveBeenCalledTimes(1);
    expect(f.ask).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });

  it('Android back on the first step asks first, and does not close', () => {
    const f = flow({ canGoBack: false, asks: true });
    const close = jest.fn();
    makeRequestClose(f.backRef, close, false, 'back')();
    expect(f.ask).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
  });

  it('the iOS swipe down asks first mid-flow, as the X does', () => {
    expect(closeReasonFor('ios')).toBe('dismiss');
    expect(closeReasonFor('android')).toBe('back');
    const f = flow({ canGoBack: true, asks: true });
    const close = jest.fn();
    makeRequestClose(f.backRef, close, false, 'dismiss')();
    expect(f.back).not.toHaveBeenCalled();
    expect(f.ask).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
  });

  it('closes at once where there is nothing to ask (consent, submitted)', () => {
    const f = flow({ canGoBack: false, asks: false });
    const close = jest.fn();
    makeRequestClose(f.backRef, close, false, 'dismiss')();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('never closes with disableClose', () => {
    const f = flow({ canGoBack: false, asks: false, disableClose: true });
    const close = jest.fn();
    makeRequestClose(f.backRef, close, true, 'back')();
    makeRequestClose({ current: null }, close, true, 'back')();
    expect(close).not.toHaveBeenCalled();
  });

  it('is the handler VerificationFlow wires', () => {
    const src = read('components/VerificationFlow.tsx');
    expect(src).toMatch(/if \(!dismissing && canGoBack\) \{\s+store\.getState\(\)\.previousStep\(\);\s+return 'navigated';/);
    expect(src).toMatch(/if \(leaveAsk\.asks\) \{\s+requestClose\(\);\s+return 'blocked';/);
    const entry = read('Verification.tsx');
    expect(entry).toContain('const CLOSE_REASON = closeReasonFor(Platform.OS);');
    expect(entry.match(/makeRequestClose\(backRef, close, blockDismiss, CLOSE_REASON\)/g)?.length).toBe(2);
  });
});

describe('every way of closing goes through it', () => {
  const flowSrc = read('components/VerificationFlow.tsx');

  it('the header X and the liveness camera X (the sheet\'s onClose)', () => {
    expect(flowSrc).toMatch(/onBack=\{onBack\}\s+onClose=\{requestClose\}/);
    expect(flowSrc).toContain('{leaveGuard.sheet}');
  });

  it('asks only where lib/leaveConfirm says so, and says whether progress is kept', () => {
    expect(flowSrc).toContain('const leaveGuard = useLeaveGuardWith(leaveAsk, closeByPerson);');
    expect(flowSrc).toContain('resumable: progressResumable(sessionId),');
    expect(flowSrc).toContain('ended: isFatal || cancelled != null || declined != null || repeatRefused != null,');
  });

  it('the photo camera X, asked inside the camera\'s own modal so Keep going returns to it', () => {
    const camera = read('components/PhotoCamera.tsx');
    expect(camera).toContain('const close = leave.request;');
    expect(camera).toMatch(/\{leave\.sheet\}\s+<\/Modal>/);
  });

  it('Leave closes once, after the sheet has gone on iOS; the sheet\'s own exits keep going', () => {
    const guard = read('components/leaveGuard.tsx');
    expect(guard).toMatch(/if \(left\.current\) return;\s+left\.current = true;/);
    expect(guard).toContain('createExitQueue(Platform.OS === \'ios\')');
    expect(guard).toContain('onStay={() => setAsking(false)}');
    const sheet = read('components/LeaveConfirmSheet.tsx');
    expect(sheet).toContain('<FloatingSheet visible={visible} onClose={onStay}');
  });

  it('Keep going comes first and is the main answer; Leave is the destructive one', () => {
    const sheet = read('components/LeaveConfirmSheet.tsx');
    expect(sheet.indexOf("label={t('general.leave.stay')}")).toBeLessThan(sheet.indexOf("label={t('general.leave.confirm')}"));
    expect(sheet).toContain('variant="ghost" labelColor={colors.error}');
    expect(sheet).toContain('accessibilityRole="header"');
  });
});

describe('the host hears a close once', () => {
  // The X, Leave, Android's back, the iOS swipe and the Modal's own onDismiss
  // after it hides can each report the same close: one guard per opening.
  it('each presentation guards its close, and every way out reaches it', () => {
    const entry = read('Verification.tsx');
    expect(entry.match(/const close = useCallback\(\(\) => \{\s+if \(closedRef\.current\) return;\s+closedRef\.current = true;/g)?.length).toBe(2);
    expect(entry.match(/onDismiss=\{blockDismiss \? undefined : close\}/g)?.length).toBe(2);
    expect(entry.match(/<VerificationFlow onClose=\{close\} backRef=\{backRef\} \/>/g)?.length).toBe(2);
    expect(entry.match(/makeRequestClose\(backRef, close, blockDismiss, CLOSE_REASON\)/g)?.length).toBe(2);
    const flow = read('components/VerificationFlow.tsx');
    // Leave, the header X and the steps' own Close all end in closeByPerson.
    expect(flow).toMatch(/const closeByPerson = useCallback\(\(\) => \{\s+if \(!submitted\) recordJourneyEvent\('flow_closed'\);\s+onClose\(\);/);
    expect(flow).toContain('<StepView step={currentStep} onClose={closeByPerson} />');
  });
});

describe('what it says about their progress', () => {
  it('promises a way back only with a session that saves it', () => {
    expect(progressResumable('ses_1')).toBe(true);
    expect(progressResumable(null)).toBe(false);
    expect(defaultText(leaveDescriptionKey(true))).toBe('Your progress is saved, so you can come back and finish later.');
    expect(defaultText(leaveDescriptionKey(false))).toBe("Your progress won't be saved, so you'll need to start again.");
  });
});

describe('its texts', () => {
  it('resolve through t() and are not customisable (the editor\'s 300 cap)', () => {
    expect(defaultText('general.leave.title')).toBe('Leave verification?');
    expect(defaultText('general.leave.stay')).toBe('Keep going');
    expect(defaultText('general.leave.confirm')).toBe('Leave');
    for (const key of Object.keys(LEAVE_TEXTS)) {
      expect(CUSTOMISABLE_KEYS.has(key)).toBe(false);
      expect(key in DEFAULT_TEXTS).toBe(false);
    }
  });
});

describeInMonorepo('its texts match the web and Flutter SDKs', () => {
  it('word for word', () => {
    const web = readPackageFile('sdk-react/src/i18n/groups/general-leave.ts');
    const flutter = readPackageFile('sdk-flutter/lib/src/i18n/defaults_leave.dart');
    for (const [key, text] of Object.entries(LEAVE_TEXTS)) {
      const quoted = text.includes("'") ? `"${text}"` : `'${text}'`;
      expect(web).toContain(`key: '${key}'`);
      expect(web).toContain(`default: ${quoted}`);
      expect(flutter).toContain(`'${key}': ${quoted}`);
    }
  });
});
