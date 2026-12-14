import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

import { useEffectiveCountry, useFlowState, useVerificationConfig, useVerificationStore } from '../components/runtime';
import {
  contactCodeLength,
  contactIsRequired,
  isValidContactEmail,
  type PhoneOtpChannel,
} from '../config/contact';
import { contactSendBody } from '../services/contactEngineApi';
import { seededPhone } from '../config/contact-prefill';
import {
  WHATSAPP_NOTICE_REFUSED_KEY, WHATSAPP_UNAVAILABLE_KEY,
  contactOrgName, initialPhoneChannel, phoneChannelChoice, phoneChannelsFor, smsFallbackOffered, whatsappConsent, whatsappNotice,
} from '../config/whatsapp-optin';
import { channelFromServer } from '../lib/contact-engine-answer';
import { otherChannelShown } from '../lib/contact-engine-links';
import { INITIAL_CODE_ENTRY, codeEntryReducer } from '../lib/contact-code-state';
import { declinedRefusalOf } from '../lib/session-declined';
import { recordJourneyEvent } from '../lib/step-log';
import { VerificationApiError } from '../services/api';
import { createStepGate, type StepGate } from '../lib/contact-step-gate';
import { codeActions, sendActions } from '../lib/contact-code-flow';
import { useText } from '../i18n/useText';
import { useContactEngine } from './useContactEngine';
import { useContactAdvance } from './useContactAdvance';
import { useSendWait } from './useSendWait';
import { useVerifiedBeat } from './useVerifiedBeat';

// ---------------------------------------------------------------------------
// The contact step's state and calls, split from ContactVerificationStep
// (200-line rule) when the phone code engine (4.9.0) arrived.
//
// Every send goes through the engine (`api.contactSendTimed`: the same path,
// body and refusal handling as `contactSend`, plus the answer's clock), and
// the engine decides the mode from the answer. Legacy mode (no `delivery`) is
// 4.5.0: the Resend link sends again, the used-up lock is the code reducer's.
// Engine mode takes the challenge, its expiry, the code length, the field's
// lock and the primary action from the engine's view. Every send and check
// goes through one gate (lib/contact-step-gate.ts): a tap while a request is
// out, the engine's resend included, does nothing (review M5-SEC-02); a check
// runs beside a resend (round 3 decision 3). The wiring itself (the sends,
// the lock, the check, the primary) is plain code in lib/contact-code-flow.ts,
// handed whole objects, so jest pins it (review M5-QA3-02, round 4).
// ---------------------------------------------------------------------------

/** The refusals of a WhatsApp send that SMS answers: WhatsApp unavailable, or the notice refused. */
const WHATSAPP_REFUSALS: readonly string[] = [WHATSAPP_UNAVAILABLE_KEY, WHATSAPP_NOTICE_REFUSED_KEY];

export function useContactCodeFlow(channel: 'email' | 'phone') {
  const config = useVerificationConfig();
  const country = useEffectiveCountry();
  const store = useVerificationStore();
  const contact = useFlowState((s) => s.contact);
  const sessionId = useFlowState((s) => s.sessionId);
  const t = useText();

  const isEmail = channel === 'email';
  const stepConfig = isEmail ? config.emailVerification : config.phoneVerification;
  const configuredLength = contactCodeLength(stepConfig);
  // The org decides which channels are on offer, per country (`countryChannels`); the person
  // can change the one in use under "Send the code by" (screens/ContactSendByRow.tsx).
  const phoneConfig = config.phoneVerification;
  // The phone field's dial-code country, reported as it opens and whenever it changes.
  const [phoneCountry, setPhoneCountry] = useState<string | null>(null);
  const offeredChannels: PhoneOtpChannel[] = isEmail ? [] : phoneChannelsFor(phoneConfig, phoneCountry);
  // WhatsApp is the default whenever Core serves it, and only a press of "Send code on WhatsApp"
  // is the opt-in (config/whatsapp-optin.ts).
  const servedName = useFlowState((s) => s.serverConfig?.branding?.companyName);
  const notice = isEmail ? null : whatsappNotice(phoneConfig, phoneCountry);
  const startVia: PhoneOtpChannel = isEmail ? 'sms' : initialPhoneChannel(phoneConfig, phoneCountry);
  const [via, setVia] = useState<PhoneOtpChannel>(startVia);
  // A new country with other channels (or another default) starts on its own default.
  const channelsKey = `${offeredChannels.join(',')}|${startVia}`;
  const lastChannelsKey = useRef(channelsKey);
  useEffect(() => {
    if (lastChannelsKey.current === channelsKey) return;
    lastChannelsKey.current = channelsKey;
    setVia(startVia);
  }, [channelsKey, startVia]);
  // The channel Core says carried the last code sent (`deliveryChannel`), in either mode.
  const [sentChannel, setSentChannel] = useState<PhoneOtpChannel | 'requested'>('requested');
  // The engine wanted a fresh code while WhatsApp was the channel: the choice shows again.
  const [rechoose, setRechoose] = useState(false);
  // Both open on what the organisation passed when it started the session
  // (`userData.email`, `userData.phone`, 2026-11-30); the person can change them.
  const [destination, setDestination] = useState(contact.emailAddress ?? config.userData?.email ?? '');
  // The phone field emits E.164 + validity from libphonenumber.
  const [phone, setPhone] = useState<{ e164: string; isValid: boolean }>(() =>
    seededPhone(contact.phoneNumber ?? config.userData?.phone),
  );
  // The code, its message and whether it is used up (lib/contact-code-state).
  const [entry, dispatch] = useReducer(codeEntryReducer, INITIAL_CODE_ENTRY);
  const setCode = useCallback((next: string) => dispatch({ type: 'typed', code: next }), []);
  const [busy, setBusy] = useState(false);
  const engineBusy = useRef<() => boolean>(() => false);
  const gateRef = useRef<StepGate | null>(null);
  gateRef.current ??= createStepGate({ onBusy: setBusy, engineBusy: () => engineBusy.current() });
  const gate = gateRef.current;
  const value = isEmail ? destination.trim() : phone.e164;

  const { recovery, advance } = useContactAdvance(channel);
  // A correct code shows the confirmed state for a beat, then moves on (screens/useVerifiedBeat.ts).
  const beat = useVerifiedBeat(advance);
  // Each wrong code shakes the cells once (components/ContactCodeEntry.tsx).
  const [wrongCodes, setWrongCodes] = useState(0);

  // Declined: the flow is already on the declined screen (the API client
  // marked it); naming the channel is all that is left here.
  const endsSession = (err: unknown): boolean => {
    const declined = declinedRefusalOf(err);
    if (declined) store.getState().markDeclined(declined, channel);
    return declined !== null;
  };

  /**
   * `switchTo: 'whatsapp'` comes only from a control labelled "Send code on WhatsApp" (the main
   * button or the code screen's link), the text Core records as shown: only that press carries the
   * opt-in (QA H3). Any other new code for a WhatsApp step ("Send a new code", 4.5.0's "Resend
   * code", the engine's own fresh send) shows the entry screen again; without a notice it goes by SMS. A resend of the code on
   * screen sends no consent: Core keeps the first one. Mirrors the web SDK's useContactChallenge.
   */
  const sendNow = async (switchTo?: PhoneOtpChannel, automatic = false): Promise<void> => {
    const pressedWhatsapp = switchTo === 'whatsapp' && !automatic;
    if (via === 'whatsapp' && notice && !pressedWhatsapp && switchTo !== 'sms') {
      setRechoose(true);
      return;
    }
    // Core named a wait for this number: the person's sends wait for it (screens/useSendWait.ts).
    if (!automatic && sendWait.held) return;
    sendWait.sending(value);
    // A code already out means this is the person asking again (drop-off insights).
    if (challengeId) recordJourneyEvent('code_resent', channel);
    const sendVia = automatic && via === 'whatsapp' ? 'sms' : (switchTo ?? via);
    if (sendVia !== via) setVia(sendVia);
    if (!automatic) setRechoose(false);
    dispatch({ type: 'request' });
    const step = await engine.send(
      contactSendBody({
        channel,
        destination: value,
        codeLength: configuredLength,
        sessionId,
        maxAttempts: stepConfig?.maxAttempts,
        country,
        via: sendVia,
        // Consent is per send, with a fresh shownAt, and only from a press of "Send code on WhatsApp".
        consent: isEmail || !pressedWhatsapp ? undefined : whatsappConsent(sendVia, notice, new Date()),
      }),
    );
    // Core refused WhatsApp for this number and SMS is offered: the row and the button switch to
    // SMS, as the refusal's words ask ("get it by text message instead").
    const refusal = step?.state.error?.key ?? null;
    if (sendVia === 'whatsapp' && refusal && WHATSAPP_REFUSALS.includes(refusal) && smsFallbackOffered(phoneConfig, phoneCountry)) {
      setVia('sms');
    }
    // A code went out (or a challenge was adopted): remember what was typed,
    // so a user who backs out and returns need not retype it.
    if (step?.clearCode) store.getState().setContactDestination(channel, value);
  };
  // A tap goes through the gate; the engine's own send runs (lib/contact-code-flow.ts).
  const { send, sendAgain } = sendActions(gate, sendNow);

  const engine = useContactEngine({
    api: store.getState().api,
    channel,
    sessionId: sessionId ?? undefined,
    stepBusy: gate.busy,
    endsSession,
    sendAgain,
    clearCode: () => dispatch({ type: 'sent' }),
    writeError: (text) => dispatch(text === null ? { type: 'request' } : { type: 'sendFailed', message: text }),
    copy: { t, texts: config.texts, language: config.language, orgName: contactOrgName(servedName, config.appearance?.companyName),
      smsOffered: smsFallbackOffered(phoneConfig, phoneCountry),
    },
    onSent: (deliveryChannel) => setSentChannel(channelFromServer(deliveryChannel)),
  });
  engineBusy.current = engine.isBusy;
  const { view } = engine;
  const challengeId = view.challengeId;
  const sendWait = useSendWait(view, value, () => dispatch({ type: 'request' }), t);

  // The lock, the check, the primary and the sent length (lib/contact-code-flow.ts).
  const { engineMode, codeLength, locked, check, primary } = codeActions({
    gate,
    engine,
    entry,
    configuredLength,
    request: async (id, code) => {
      const res = await store.getState().api
        .contactCheck({ challengeId: id, code, ...(sessionId ? { sessionId } : {}), ...(country ? { country } : {}) })
        .catch((err: unknown) => {
          if (err instanceof VerificationApiError && (err.code === 'invalid_code' || err.code === 'too_many_attempts')) {
            recordJourneyEvent('code_invalid', channel);
            setWrongCodes((n) => n + 1);
          }
          throw err;
        });
      return res.token;
    },
    verified: (token) => {
      store.getState().setContactVerified(channel, value, token);
      beat.start();
    },
    endsSession,
    dispatch,
    t,
    send,
  });

  // The sheet header cannot see this step, so publish what it captions: the
  // channel in play (the server's, in engine mode) and the destination once
  // a code is out.
  const shownVia = engineMode && view.channel !== 'requested' ? view.channel : sentChannel !== 'requested' ? sentChannel : via;
  const choice = isEmail ? null : phoneChannelChoice(phoneConfig, notice, via, shownVia, phoneCountry);
  useEffect(() => {
    store.getState().setContactChallenge({
      channel,
      ...(isEmail ? {} : { via: shownVia, ...(phoneCountry ? { country: phoneCountry } : {}) }),
      // Only while the code screen shows: Change brings the entry screen back with its own words.
      ...(challengeId && !rechoose ? { destination: value } : {}),
    });
  }, [store, channel, isEmail, shownVia, phoneCountry, challengeId, rechoose, value]);

  return {
    config,
    country,
    contact,
    isEmail,
    required: contactIsRequired(stepConfig),
    inputStyle: stepConfig?.inputStyle ?? 'segmented',
    // Letters as well as digits, when the org turned it on in the builder.
    alphanumeric: stepConfig?.alphanumericCode === true,
    offeredChannels,
    via,
    setVia,
    setPhoneCountry,
    // After Core texted the code by itself, only Resend: another channel would send a second code.
    // "Text me instead" is a resend by SMS: only while Core still allows another code.
    otherChannel: otherChannelShown<PhoneOtpChannel>(choice?.otherChannel ?? null, engineMode, view),
    // WhatsApp is on offer and no code is out (or the entry screen shows again): the channel row
    // and the main button that sends by the chosen channel (screens/ContactActions.tsx).
    whatsappChoice: !!(choice?.showsChoice && notice && (!challengeId || rechoose)),
    /** A code is on screen (not while the entry screen shows again). */
    codeOut: challengeId !== null && !rechoose,
    /**
     * The code screen's Change: the entry screen again with the number or email still in it, to
     * edit and send again. Any new send clears it; until then the code on screen still stands.
     */
    changeDestination: (): void => {
      setRechoose(true);
      dispatch({ type: 'request' });
    },
    /** The channel Core says carried the code, for the code screen's words. */
    shownVia,
    /** Wrong codes so far: each one shakes the cells. */
    wrongCodes,
    /** A correct code: the confirmed state shows for a beat before the flow moves on. */
    justVerified: beat.justVerified,
    /**
     * The code screen's other-channel link. "Text me instead" resends the same challenge by SMS
     * (`/contact/resend` with `switchTo: 'sms'`); "Send code on WhatsApp" is a press, so a new
     * `/contact/send` with a fresh opt-in. Before the engine (4.5.0 Core) both are a new send.
     */
    switchChannel: (to: PhoneOtpChannel): void => {
      if (to === 'sms' && engineMode) {
        setVia('sms');
        engine.textInstead();
        return;
      }
      void send(to);
    },
    destination,
    setDestination,
    phone,
    setPhone,
    canSend: (isEmail ? isValidContactEmail(value) : phone.isValid) && !sendWait.held,
    sendWait,
    entry,
    setCode,
    busy,
    recovery,
    advance,
    engine,
    engineMode,
    challengeId,
    codeLength,
    locked,
    send,
    check,
    primary,
  };
}

export type ContactCodeFlow = ReturnType<typeof useContactCodeFlow>;

