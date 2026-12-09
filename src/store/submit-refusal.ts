import type { VerificationState } from './state';
import { cancelledRefusalOf } from '../lib/session-cancelled';
import { declinedRefusalOf } from '../lib/session-declined';
import { repeatRefusalOf } from '../lib/repeat-refusal';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

type TerminalMarks = Pick<VerificationState, 'markCancelled' | 'markDeclined' | 'markRepeatRefused'>;

/**
 * Does a failed submission end the run on a terminal screen? True for the
 * refusals no retry or go-back can help: a cancelled session, a declined one
 * (already marked by the API client's onRefusal; marked again harmlessly), and
 * a refused repeat (`already_verified`, `verification_pending`). Each is
 * marked on the store, so the flow swaps to its screen, which reports
 * `onError` once; the submitted step then shows and reports nothing itself.
 */
export function endsOnTerminalScreen(marks: TerminalMarks, err: unknown, t: TextFn = defaultText): boolean {
  const cancelled = cancelledRefusalOf(err, t);
  if (cancelled) {
    marks.markCancelled(cancelled.message);
    return true;
  }
  const declined = declinedRefusalOf(err);
  if (declined) {
    marks.markDeclined(declined);
    return true;
  }
  const repeat = repeatRefusalOf(err);
  if (repeat) {
    marks.markRepeatRefused(repeat);
    return true;
  }
  return false;
}
