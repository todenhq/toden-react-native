import React, { useRef } from 'react';
import { View } from 'react-native';

import { useFlowState } from '../components/runtime';
import { ContactActions } from './ContactActions';
import { ContactEntryPanel } from './ContactEntryPanel';
import { ContactVerifiedPanel } from './ContactVerifiedPanel';
import { ContactCodeActions, ContactCodeStep } from './ContactCodeStep';
import { ContactVerifiedBeat } from './ContactVerifiedBeat';
import { useContactCodeFlow } from './useContactCodeFlow';
import { useResendFocusHandoff } from './useResendFocusHandoff';
import { useText } from '../i18n/useText';
import { ContactResendControl } from './ContactResendControl';
import { ResendPill } from './ResendPill';
import { SEND_CODE_ON_WHATSAPP, TEXT_ME_INSTEAD_KEY } from '../config/whatsapp-optin';
import { otherChannelOpen } from '../lib/contact-engine-links';
import { sendNewPrimary } from '../lib/contact-engine-copy';
import { contactHandoff } from '../lib/contact-resend-focus';
import { codePanelKeys } from '../lib/contact-code-flow';
import { codeSentCustomised, companyName } from '../lib/contact-code-screen';
import { contactEntryCopy } from '../config/contact';
import { isScopedBusiness } from '../lib/scope';

// ---------------------------------------------------------------------------
// Contact-verification OTP step — email or phone, one component, two mounts.
//
//   enter destination → send → code entry → verified → continue
//
// The proof token is single-use and rides the /verify submission. The server
// enforces whether it was required; the `required: false` skip here is UX, and
// a skipped optional check simply submits without the proof.
//
// State and calls live in useContactCodeFlow (200-line rule). With Core's
// phone code engine on (4.9.0), a send answer carrying `delivery` puts the
// step in engine mode: the code panel then shows the delivery status line and
// the server-timed resend control. Without it the step is 4.5.0, unchanged.
// ---------------------------------------------------------------------------

export function ContactVerificationStep({
  channel,
}: {
  channel: 'email' | 'phone';
}): React.ReactElement {
  const flow = useContactCodeFlow(channel);
  const serverConfig = useFlowState((s) => s.serverConfig);
  const t = useText();
  const { config, contact, isEmail, entry, engine, challengeId, codeLength } = flow;
  const { code, error, attemptsLeft, usedUp } = entry;
  const alreadyVerified = isEmail ? contact.emailToken != null : contact.phoneToken != null;
  const view = engine.view;
  const resendBusy = flow.busy || engine.busy;
  const primaryRef = useRef<View>(null);
  // The used-up primary IS the resend: tappable only when a resend can go now.
  const resendWaits = flow.engineMode && view.primary === 'resendNew' && (view.resend !== 'ready' || resendBusy);
  // A send limit's known wait holds "Send a new code" too (canSend holds Send, whichever channel it names).
  const primaryDisabled = !flow.codeOut
    ? !flow.canSend
    : flow.engineMode
      ? view.primary === 'verify'
        ? code.length !== codeLength
        : resendWaits || (view.primary === 'sendNew' && flow.sendWait.held)
      : !usedUp && code.length !== codeLength;
  // Where focus goes when the resend control leaves after a tap (M5R2-05, M5R3-A11Y-04).
  const handoff = useResendFocusHandoff({
    ...contactHandoff(flow, view, challengeId, primaryDisabled),
    primary: primaryRef,
  });
  const keys = codePanelKeys({ engineMode: flow.engineMode, challengeId, codeEpoch: engine.codeEpoch, fieldFocus: handoff.fieldFocus });

  // A correct code: the confirmed state for a beat, in place of the code screen (screens/useVerifiedBeat.ts).
  if (flow.justVerified) return <ContactVerifiedBeat channel={channel} />;

  // Returning to a step already passed — nothing left to do here.
  if (alreadyVerified) {
    return (
      <ContactVerifiedPanel
        isEmail={isEmail}
        destination={isEmail ? contact.emailAddress : contact.phoneNumber}
        onContinue={flow.advance}
      />
    );
  }

  const sendsNew = flow.engineMode ? view.primary === 'sendNew' || view.primary === 'resendNew' : usedUp;
  // One label for its words and its waiting name (round 4, A11Y-02).
  const sendNew = sendNewPrimary(flow.engineMode, resendWaits, t);

  // The person's own taps: the only changes the focus hand-off follows.
  const tapResend = (): void => {
    handoff.tapped();
    engine.resend();
  };
  const tapPrimary = (): void => {
    handoff.tapped();
    // Back on the entry screen from the code screen's Change, the primary sends a new code.
    if (flow.codeOut) flow.primary();
    else void flow.send();
  };

  // One frame for both halves, like web: the panel swaps, the actions stay put.
  return (
    <View>
      {flow.codeOut ? (
        <ContactCodeStep
          // A fresh field for each code sent, a resend of the same challenge
          // included. On iOS a TextInput that goes from editable={false} back
          // to true can stay locked, and autoFocus only runs on mount;
          // remounting gives the new code an editable, empty, focused field.
          // Legacy keys the panel on the challenge, as 4.5.0 did (QA3-06).
          // Engine mode keeps the panel (its live regions) and remounts only
          // the field, per code (review A2; lib/contact-code-flow.ts).
          key={keys.panel}
          fieldKey={keys.field}
          codeLength={codeLength}
          inputStyle={flow.inputStyle}
          alphanumeric={flow.alphanumeric}
          code={code}
          busy={flow.busy}
          usedUp={flow.locked}
          error={error}
          attemptsLeft={attemptsLeft}
          expiresAt={view.expiresAt}
          onChange={flow.setCode}
          onCheck={(full) => void flow.check(full)}
          engine={flow.engineMode ? { view, codeEpoch: engine.codeEpoch } : undefined}
          // Resend as a small pill under the boxes rather than a big button beside the SMS one.
          // Resend and the other channel as small pills right after the boxes, away from Verify code.
          resend={(
            <>
              {flow.engineMode ? (
                <ContactResendControl pill view={view} busy={resendBusy} onResend={tapResend} />
              ) : flow.locked ? null : (
                <ResendPill label={t('contact.code.resend')} disabled={flow.busy} onPress={() => void flow.send()} />
              )}
              {flow.otherChannel ? (
                <ResendPill
                  // WhatsApp: the opt-in's own words, which Core records as shown (QA H3).
                  label={flow.otherChannel === 'sms' ? t(TEXT_ME_INSTEAD_KEY) : SEND_CODE_ON_WHATSAPP}
                  glyph={flow.otherChannel === 'sms' ? 'sms' : 'whatsapp'}
                  disabled={flow.busy || (flow.engineMode ? resendBusy || !otherChannelOpen(view.resend) : false)}
                  onPress={() => flow.switchChannel(flow.otherChannel!)}
                />
              ) : null}
            </>
          )}
          liveError={flow.sendWait.liveText}
          channel={channel}
          shownVia={isEmail ? null : flow.shownVia}
          onChangeDestination={flow.changeDestination}
          wrongCodes={flow.wrongCodes}
          verified={alreadyVerified}
          environment={serverConfig.environment}
          destination={isEmail ? flow.destination.trim() : flow.phone.e164}
          codeSentCustomised={codeSentCustomised(config.texts, channel, flow.alphanumeric)}
          company={companyName(config.appearance?.companyName, serverConfig.branding?.companyName)}
        />
      ) : (
        <ContactEntryPanel
          isEmail={isEmail}
          recovery={flow.recovery}
          email={flow.destination}
          onEmailChange={flow.setDestination}
          onPhoneChange={flow.setPhone}
          phoneValue={flow.phone.e164 || undefined}
          defaultCountry={config.phoneVerification?.defaultCountry ?? flow.country ?? serverConfig.geoCountry ?? undefined}
          geoCountry={serverConfig.geoCountry}
          error={error}
          liveError={flow.sendWait.liveText}
          disabled={flow.busy}
          // The "Send the code by" row, while WhatsApp is on offer and no code is out.
          offeredChannels={flow.whatsappChoice ? flow.offeredChannels : []}
          via={flow.via}
          onPickChannel={flow.setVia}
          onCountryChange={flow.setPhoneCountry}
          copy={contactEntryCopy(channel, flow.offeredChannels, t, isScopedBusiness(config))}
        />
      )}

      <ContactActions
        // The choice shows again (no code panel) when the engine needed a fresh code after WhatsApp.
        hasChallenge={flow.codeOut}
        codeUsedUp={sendsNew}
        sendNewLabel={sendNew.label}
        busy={flow.busy}
        disabled={primaryDisabled}
        required={flow.required}
        isEmail={isEmail}
        // While it waits, the used-up primary keeps one name, not a per-second
        // one, built from its visible label (review A4, M5R2-08).
        accessibilityLabel={sendNew.name}
        primaryRef={primaryRef}
        onPrimary={tapPrimary}
        onSkip={flow.advance}
        // Only a press of "Send code on WhatsApp" sends by WhatsApp with the opt-in.
        choice={flow.whatsappChoice ? {
          via: flow.via,
          onSend: () => { handoff.tapped(); void flow.send(flow.via); },
        } : null}
        // Under "Verify code": Resend and the other channel, while a code is on screen.
        secondary={flow.codeOut ? (
          <ContactCodeActions
            busy={flow.busy}
            usedUp={flow.locked}
            otherChannel={flow.otherChannel}
            onResend={(switchTo) => (switchTo ? flow.switchChannel(switchTo) : void flow.send())}
            engine={flow.engineMode ? { view, busy: resendBusy, onResend: tapResend } : undefined}
            withResend={false}
            withOther={false}
          />
        ) : null}
      />
    </View>
  );
}
