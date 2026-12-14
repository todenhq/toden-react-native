import React from 'react';
import { useWindowDimensions, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { UiButton } from '../components/UiButton';
import { StaggerIn } from '../components/StaggerIn';
import { ContactCodeEntry } from '../components/ContactCodeEntry';
import { ExpiryCountdown } from '../components/ExpiryCountdown';
import { Icon } from '../components/Icon';
import { WhatsAppIcon } from '../components/WhatsAppIcon';
import { channelLabel, type PhoneOtpChannel } from '../config/contact';
import type { OtpInputStyle } from '../types/workflow';
import { useText } from '../i18n/useText';
import { SEND_CODE_ON_WHATSAPP, TEXT_ME_INSTEAD_KEY } from '../config/whatsapp-optin';
import { otherChannelOpen } from '../lib/contact-engine-links';
import {
  changeNameKey, codeHintKey, codeSentKey, enterCodeKey, formatContactDestination, privateCaption, sentByKey, testModeCode,
} from '../lib/contact-code-screen';
import type { EngineView } from '../lib/contact-engine-view';
import { AskHero, AskReasons } from './BackgroundAskParts';
import { ContactDeliveryStatus } from './ContactDeliveryStatus';
import { ContactEngineAlert } from './ContactEngineAlert';
import { ContactResendButton } from './ContactResendControl';
import { UiAlert } from '../components/UiAlert';
import { ContactErrorAlert } from './ContactWaitWords';

// ---------------------------------------------------------------------------
// The second half of a contact check: the code has been sent, now enter it.
//
// Split from ContactVerificationStep (200-line rule). Auto-submits on the last
// digit — the user has already typed the whole code by then, and making them
// press a button as well is a step for nothing.
//
// Laid out as the chip intro is (nfc/NfcIntro.tsx, user 2026-12-13, React
// Native), from the same parts (BackgroundAskParts): the channel's glyph in
// the hero, "Enter the 6-digit code" with where to look under it (an
// organisation's own `codeSent` wording wins), the Sandbox and Development
// test-mode callout, the code boxes with the delivery status (or the legacy
// expiry) under them, and the grouped card: where the code went with Change,
// and keeping it private. The actions under the primary button
// (ContactCodeActions): "Resend code" (its countdown in engine mode) and the
// other channel ("Get it by SMS", or the fixed "Send code on WhatsApp").
//
// With Core's phone code engine (`engine`, 4.9.0) the panel adds the delivery
// status line under the field and the server-timed resend, and shows the
// expiry only when Core named one. In engine mode this panel stays mounted
// across a resent code and only the field remounts (`fieldKey`), so the status
// line and the alert keep their live regions (review A2); the switch action
// also waits while Core's cooldown or a request runs (review M5-SEC-02/03).
// ---------------------------------------------------------------------------

export function ContactCodeStep({
  fieldKey,
  codeLength,
  inputStyle,
  alphanumeric,
  code,
  busy,
  usedUp = false,
  error,
  attemptsLeft,
  expiresAt,
  onChange,
  onCheck,
  engine,
  resend = null,
  liveError = null,
  channel = 'phone',
  shownVia = null,
  onChangeDestination,
  wrongCodes = 0,
  verified = false,
  environment = null,
  destination = '',
  codeSentCustomised = false,
  company = null,
}: {
  /** Remounts the field for each code sent: an editable, empty, focused field (iOS). */
  fieldKey: string;
  codeLength: number;
  inputStyle: OtpInputStyle;
  /** Letters as well as digits (config `alphanumericCode`). */
  alphanumeric?: boolean;
  code: string;
  busy: boolean;
  /**
   * The code's attempts are spent: the field is disabled (no typing, paste,
   * autofill or auto-submit) until a new code is sent from the primary button.
   */
  usedUp?: boolean;
  error: string | null;
  attemptsLeft?: number;
  /** ISO expiry from the send response; null falls back to static copy. */
  expiresAt: string | null;
  onChange: (code: string) => void;
  onCheck: (code: string) => void;
  /** Engine mode only: the engine's view and its code epoch. */
  engine?: { view: EngineView; codeEpoch: number };
  /** The small pills drawn right after the code boxes, away from Verify code: Resend, and the other channel beside it. */
  resend?: React.ReactNode;
  /** A send limit's countdown, shown in place of `error`, which is what is heard (screens/ContactWaitWords.tsx). */
  liveError?: string | null;
  /** Which step: the glyph, the hint, Change's name. */
  channel?: 'email' | 'phone';
  /** The channel Core says carried the code (phone). */
  shownVia?: PhoneOtpChannel | null;
  /** Change: back to the entry screen with the number or email still in it. */
  onChangeDestination?: () => void;
  /** Wrong codes so far: each shakes the boxes. */
  wrongCodes?: number;
  /** The code was right: the boxes take the success colour. */
  verified?: boolean;
  /** The server environment: Sandbox and Development show the test-mode callout. */
  environment?: string | null;
  /** Where the code went (E.164 or the email). */
  destination?: string;
  /** The workflow rewords `contact.*.codeSent`: its words go under the title instead of the hint. */
  codeSentCustomised?: boolean;
  /** The organisation's name for the privacy row, when known. */
  company?: string | null;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const alertTitle = !error
    ? null
    : attemptsLeft !== undefined
      ? t(attemptsLeft === 1 ? 'contact.error.withAttemptLeft' : 'contact.error.withAttemptsLeft', { error, count: attemptsLeft })
      : error;
  const testCode = testModeCode(environment, codeLength);
  const shown = formatContactDestination(channel, destination);
  const description = codeSentCustomised
    ? t(codeSentKey(channel, alphanumeric === true), { codeLength, destination, channel: shownVia ? channelLabel(shownVia, t) : undefined })
    : t(codeHintKey(channel, shownVia));
  const privacy = privateCaption(company);
  const glyph = <ChannelGlyph channel={channel} via={shownVia} size={20} />;

  return (
    <View>
      <View style={{ height: spacing.md }} />
      {/* The channel's hero beside the title and its hint, on one row (user, 2026-12-13). */}
      <StaggerIn>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <AskHero icon={channel === 'email' ? 'mail' : 'message-square'} glyph={<ChannelGlyph channel={channel} via={shownVia} size={26} />} />
          <View style={{ flex: 1 }}>
            <UiText variant="heading2" accessibilityRole="header">
              {t(enterCodeKey(alphanumeric === true), { codeLength })}
            </UiText>
            <View style={{ height: spacing.xs }} />
            <UiText variant="bodyMedium" color={colors.textSecondary}>
              {description}
            </UiText>
          </View>
        </View>
      </StaggerIn>

      {testCode !== null ? (
        <>
          <View style={{ height: spacing.lg }} />
          <TestModeCallout code={testCode} />
        </>
      ) : null}

      <View style={{ height: spacing.lg }} />
      <StaggerIn delayMs={240}>
        <ContactCodeEntry
          wrongCodes={wrongCodes}
          verified={verified}
          key={fieldKey}
          code={code}
          onChange={onChange}
          codeLength={codeLength}
          style={inputStyle}
          alphanumeric={alphanumeric}
          disabled={busy || usedUp}
          onComplete={onCheck}
        />
        {/* One small line under the boxes: the engine's delivery status (one timer only,
            the resend countdown), else the legacy expiry. */}
        {engine ? (
          <ContactDeliveryStatus delivery={engine.view.delivery} statusKey={engine.view.statusKey} codeEpoch={engine.codeEpoch} />
        ) : (
          <View style={{ marginTop: spacing.sm }}>
            {expiresAt ? <ExpiryCountdown expiresAt={expiresAt} /> : <UiText variant="bodySmall">{t('contact.code.expiresSoon')}</UiText>}
          </View>
        )}
        {/* Resend as a small pill right after the boxes, away from Verify code, so it is
            not pressed by mistake (user, 2026-12-13). */}
        {resend ? (
          <View style={{ marginTop: spacing.sm, alignSelf: 'stretch', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
            {resend}
          </View>
        ) : null}
      </StaggerIn>

      {engine ? (
        <ContactEngineAlert title={alertTitle} live={liveError} />
      ) : alertTitle ? (
        // A tinted error card rather than a line of small text: a wrong or
        // used-up code is the one thing the applicant must notice here. The
        // remaining count is what stops someone burning the whole budget
        // guessing; without it there is no signal the code is about to die.
        <View style={{ marginTop: spacing.md }}>
          {/* The title, as Flutter does: the foreground colour and semibold.
              As the message it was drawn one step quieter, in grey. */}
          {liveError ? <ContactErrorAlert title={alertTitle} live={liveError} /> : <UiAlert variant="error" title={alertTitle} />}
        </View>
      ) : null}

      <View style={{ height: spacing.lg }} />
      <AskReasons
        reasons={[
          {
            icon: channel === 'email' ? 'mail' : 'message-square',
            glyph,
            title: shown,
            caption: t(sentByKey(channel, shownVia)),
            trailing: onChangeDestination ? (
              <UiButton
                variant="ghost"
                fullWidth={false}
                label={t('contact.codeScreen.change')}
                accessibilityLabel={t(changeNameKey(channel))}
                disabled={busy}
                onPress={onChangeDestination}
              />
            ) : undefined,
          },
          {
            icon: 'lock',
            title: t('contact.codeScreen.privateTitle'),
            caption: t(privacy.key, privacy.company ? { company: privacy.company } : undefined),
          },
        ]}
      />
    </View>
  );
}

/**
 * Under the primary button: "Resend code" (engine mode: its countdown, disabled while it waits;
 * legacy: a new send) and the other channel ("Get it by SMS", or after Core fell back to SMS the
 * fixed "Send code on WhatsApp", the opt-in's own words), side by side at equal width, stacked
 * when large text would not fit. A used-up code's primary already sends a new one, so Resend
 * is not repeated.
 */
export function ContactCodeActions({
  busy,
  usedUp = false,
  otherChannel,
  onResend,
  engine,
  withResend = true,
  withOther = true,
}: {
  busy: boolean;
  usedUp?: boolean;
  /** Whether Resend sits in this row. False while it sits under the code boxes as a small pill instead (user, 2026-12-13). */
  withResend?: boolean;
  /** Whether the other channel sits in this row. False while it sits beside Resend under the code boxes (user, 2026-12-13). */
  withOther?: boolean;
  /** The channel NOT in use, when the workflow offers a second one. */
  otherChannel: PhoneOtpChannel | null;
  /** Resends; with a channel, switches to it first. */
  onResend: (switchTo?: PhoneOtpChannel) => void;
  /** Engine mode only: the engine's view, whether it is busy, and its resend tap. */
  engine?: { view: EngineView; busy: boolean; onResend: () => void };
}): React.ReactElement | null {
  const t = useText();
  const { fontScale } = useWindowDimensions();
  const switchBusy = busy || (engine ? engine.busy || !otherChannelOpen(engine.view.resend) : false);
  const resend = !withResend ? null : engine ? (
    <ContactResendButton view={engine.view} busy={engine.busy || busy} onResend={engine.onResend} />
  ) : usedUp ? null : (
    <UiButton variant="outline" label={t('contact.code.resend')} disabled={busy} onPress={() => onResend()} />
  );
  const other = otherChannel && withOther ? (
    <UiButton
      variant="outline"
      // WhatsApp: the opt-in's own words, which Core records as shown (QA H3).
      label={otherChannel === 'sms' ? t(TEXT_ME_INSTEAD_KEY) : SEND_CODE_ON_WHATSAPP}
      disabled={switchBusy}
      onPress={() => onResend(otherChannel)}
    />
  ) : null;
  if (!resend && !other) return null;
  // Large text: one above the other, so neither label is cut.
  const stacked = fontScale > 1.3;
  return (
    <StaggerIn delayMs={360}>
      <View style={{ flexDirection: stacked ? 'column' : 'row', gap: spacing.sm }}>
        {resend ? <View style={stacked ? undefined : { flex: 1 }}>{resend}</View> : null}
        {other ? <View style={stacked ? undefined : { flex: 1 }}>{other}</View> : null}
      </View>
    </StaggerIn>
  );
}

/** The channel's glyph in the primary colour: the WhatsApp mark, the message bubble, the envelope. */
function ChannelGlyph({ channel, via, size }: { channel: 'email' | 'phone'; via: PhoneOtpChannel | null; size: number }): React.ReactElement {
  const { colors } = useTheme();
  if (channel === 'email') return <Icon name="mail" size={size} color={colors.primary} />;
  return via === 'whatsapp'
    ? <WhatsAppIcon size={size} color={colors.primary} />
    : <Icon name="message-square" size={size} color={colors.primary} />;
}

/**
 * Sandbox and Development: Core's test code as one slim line in the brand
 * colour (user, 2026-12-13: simpler, finer, slimmer than the card it was):
 * the flask, "Test mode" in bold and the line, on a faint primary tint with a
 * thin edge.
 */
function TestModeCallout({ code }: { code: string }): React.ReactElement {
  const t = useText();
  const { colors } = useTheme();
  const title = t('contact.codeScreen.testModeTitle');
  const body = t('contact.codeScreen.testModeBody', { code });
  return (
    <View
      testID="contact-test-mode"
      accessible
      accessibilityLabel={`${title}. ${body}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: spacing.xs,
        paddingVertical: spacing.xs,
        paddingHorizontal: spacing.sm,
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: `${colors.primary}66`,
        backgroundColor: `${colors.primary}14`,
      }}
    >
      <Icon name="flask" size={14} color={colors.primary} />
      <UiText variant="bodySmall" color={colors.primary} style={{ flexShrink: 1 }}>
        <UiText variant="bodySmall" color={colors.primary} style={{ fontWeight: '700' }}>{title}</UiText>
        {'  '}
        {body}
      </UiText>
    </View>
  );
}
