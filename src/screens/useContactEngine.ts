import { useEffect, useReducer, useRef } from 'react';
import { Platform } from 'react-native';

import { createContactEngineDriver, type CheckOutcome, type EngineDriver, type EngineDriverApi } from '../lib/contact-engine-driver';
import { engineErrorTextAt, type EngineCopy } from '../lib/contact-engine-copy';
import { bindEngine, type ContactEngineBinding } from '../lib/contact-engine-binding';
import { createEngineAnnouncements } from '../lib/contact-engine-announcements';
import { msUntilExpiry, type EngineView } from '../lib/contact-engine-view';
import { speak } from './contactAnnounce';
import { recordJourneyEvent } from '../lib/step-log';

export type { ContactEngineBinding } from '../lib/contact-engine-binding';
export type { CheckOutcome };

// ---------------------------------------------------------------------------
// The contact step's phone code engine, bound to React (SDK 4.9.0).
//
// A thin binding over lib/contact-engine-driver.ts, which owns the state, the
// calls, the delivery poller and the automatic resend retry. This hook adds
// what is React's: a re-render on every change, a 1 s ticker that runs only
// while the resend control is counting down (re-reading the clock, never
// counting), the one-off announcements (lib/contact-engine-announcements.ts:
// the ready text when a wait ends, naming the control on screen, and on iOS
// a resend note when it appears), and the driver's disposal on unmount. What
// the step gets is `bindEngine` (lib/contact-engine-binding.ts), plain code.
// ---------------------------------------------------------------------------

export interface ContactEngineOptions {
  api: EngineDriverApi;
  channel: 'email' | 'phone';
  sessionId: string | undefined;
  /** Read when the engine acts, not at render (a check may have started since). */
  stepBusy: () => boolean;
  endsSession: (err: unknown) => boolean;
  /** The step's own send, for the fallback and fresh sends the engine asks for. */
  sendAgain: () => void;
  clearCode: () => void;
  writeError: (text: string | null) => void;
  copy: EngineCopy;
  /** A send Core answered with a code: its `deliveryChannel`, for either mode. */
  onSent?: (deliveryChannel: unknown) => void;
}

const WAITING: ReadonlyArray<EngineView['resend']> = ['countdown', 'retryWait'];

export function useContactEngine(options: ContactEngineOptions): ContactEngineBinding {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  // The driver lives as long as the step; callbacks always reach the latest render.
  const latest = useRef(options);
  latest.current = options;
  const driverRef = useRef<EngineDriver | null>(null);
  if (driverRef.current === null) {
    driverRef.current = createContactEngineDriver({
      api: {
        contactSendTimed: async (body) => {
          const answer = await latest.current.api.contactSendTimed(body);
          latest.current.onSent?.(answer.body?.deliveryChannel);
          return answer;
        },
        contactChallengeStatus: (id, sessionId, ...token) => latest.current.api.contactChallengeStatus(id, sessionId, ...token),
        contactResend: async (body) => {
          const answer = await latest.current.api.contactResend(body);
          // A new code out is the person asking again (drop-off insights, as a legacy resend).
          if (answer.kind === 'http' && answer.status >= 200 && answer.status < 300) {
            recordJourneyEvent('code_resent', latest.current.channel);
          }
          return answer;
        },
      },
      context: { previewMode: false, contactChannel: options.channel },
      sessionId: () => latest.current.sessionId,
      stepBusy: () => latest.current.stepBusy(),
      endsSession: (err) => latest.current.endsSession(err),
      send: () => latest.current.sendAgain(),
      clearCode: () => latest.current.clearCode(),
      writeError: (state, nowMs) => latest.current.writeError(engineErrorTextAt(state.error, nowMs, latest.current.copy)),
      onChange: rerender,
    });
  }
  const driver = driverRef.current;

  useEffect(() => {
    // Strict mode mounts twice: the second mount revives what the first unmount disposed.
    driver.resume();
    return () => driver.dispose();
  }, [driver]);

  const binding = bindEngine(driver);
  const { view } = binding;
  // The resend control's countdown, or a send limit's wait the alert counts down.
  const waiting = WAITING.includes(view.resend) || view.errorWaitSeconds !== null;
  useEffect(() => {
    if (!waiting) return undefined;
    const id = setInterval(rerender, 1000);
    return () => clearInterval(id);
  }, [waiting]);
  // One render when the code expires, so its line shows with nothing else ticking.
  const state = driver.state();
  const untilExpiry = msUntilExpiry(state, Date.now());
  const expiryDue = untilExpiry !== null && untilExpiry > 0 ? untilExpiry : null;
  useEffect(() => {
    if (expiryDue === null) return undefined;
    const id = setTimeout(rerender, expiryDue + 50);
    return () => clearTimeout(id);
    // Re-armed per code: the expiry moves only with a new code or a new clock offset.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.expiresAt, state.offsetMs, state.challengeId, expiryDue === null]);

  // The ready text when a wait ends, and a note when it appears: each once.
  const hear = useRef<ReturnType<typeof createEngineAnnouncements> | null>(null);
  hear.current ??= createEngineAnnouncements(Platform.OS);
  const listen = hear.current;
  useEffect(() => {
    for (const key of listen(view)) speak(latest.current.copy.t(key));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the view's three fields are what it reads
  }, [listen, view.resend, view.primary, view.resendNoteKey]);

  return binding;
}
