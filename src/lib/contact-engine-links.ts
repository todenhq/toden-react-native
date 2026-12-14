// ─── The code screen's ways on, read off the engine view ─────────────────────
//
// The other-channel link and the alert a replayed send earns, split from
// contact-engine-view.ts for the 200-line rule. Pure.

import type { DeliveryStatus } from './contact-engine-answer';
import { RESEND_CAN_HAPPEN, type EngineView, type ResendView } from './contact-engine-view';

/**
 * The "Send by {channel} instead" link in engine mode (review M5-SEC-03): it
 * waits while Core's cooldown or a request runs, so repeated taps cannot each
 * post /contact/send. When no resend can happen ('hidden') it stays open: it
 * may be the only way to try another channel.
 */
export function otherChannelOpen(resend: ResendView): boolean {
  return resend !== 'countdown' && resend !== 'retryWait' && resend !== 'busy';
}

/**
 * The code screen's other-channel link in engine mode: none after Core's own
 * SMS fallback, and no "Text me instead" (`sms`) once Core allows no further
 * code, since the switch is a resend. "Send by WhatsApp instead" is a new send
 * and stays. Legacy mode keeps what was offered.
 */
export function otherChannelShown<C extends string>(
  offered: C | null,
  engineMode: boolean,
  view: Pick<EngineView, 'smsFallback' | 'textInsteadOpen'>,
): C | null {
  if (!engineMode) return offered;
  if (view.smsFallback) return null;
  return offered === 'sms' && !view.textInsteadOpen ? null : offered;
}

/** The alert a replayed send answer earns, read from the view AFTER the update. */
export function replayErrorKey(view: EngineView, status: DeliveryStatus | undefined): string {
  if (view.codeField === 'enabled' && status !== 'failed') return 'contact.error.codeAlreadySent';
  if (RESEND_CAN_HAPPEN.includes(view.resend)) return 'contact.error.resendInstead';
  return 'contact.error.sendNotYet';
}
