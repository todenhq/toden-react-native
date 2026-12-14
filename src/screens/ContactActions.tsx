import React from 'react';
import { View, type View as ViewHandle } from 'react-native';

import { spacing } from '../config/theme';
import { UiButton } from '../components/UiButton';
import { ContactFooterNote } from './ContactFooterNote';
import { StaggerIn } from '../components/StaggerIn';
import { useText } from '../i18n/useText';
import { SEND_NEW_CODE_KEY } from '../lib/contact-code-state';
import { SEND_CODE_ON_WHATSAPP } from '../config/whatsapp-optin';
import type { PhoneOtpChannel } from '../config/contact';

// ---------------------------------------------------------------------------
// The contact step's footer: the one primary action (send, then verify), the
// optional skip, and the reassurance note. Split from ContactVerificationStep
// (200-line rule); the step owns every decision and this only renders them.
// ---------------------------------------------------------------------------

export function ContactActions({
  hasChallenge,
  codeUsedUp = false,
  sendNewLabel,
  busy,
  disabled,
  required,
  isEmail,
  accessibilityLabel,
  primaryRef,
  onPrimary,
  onSkip,
  choice = null,
  secondary = null,
}: {
  /** A code is out: the button verifies instead of sending. */
  hasChallenge: boolean;
  /** The code's attempts are spent: the button sends a new code. */
  codeUsedUp?: boolean;
  /** Its words then: `contact.code.sendNew` in engine mode, 4.5.0's constant in legacy. */
  sendNewLabel?: string;
  busy: boolean;
  disabled: boolean;
  /** `required: false` adds the skip; the server enforces the rest. */
  required: boolean;
  isEmail: boolean;
  /** A static screen-reader name for the primary while it waits (engine mode). */
  accessibilityLabel?: string;
  /** The primary's view: focus is handed to it when the resend control leaves (M5R2-05). */
  primaryRef?: React.Ref<ViewHandle>;
  onPrimary: () => void;
  onSkip: () => void;
  /**
   * WhatsApp is on offer and no code is out: the Send button sends by the chosen channel. With
   * WhatsApp it reads "Send code on WhatsApp", Core's own words, and its press is the opt-in
   * (config/whatsapp-optin.ts); with SMS it is the ordinary "Send code" and sends no opt-in.
   */
  choice?: { via: PhoneOtpChannel; onSend: () => void } | null;
  /** Under the primary while a code is out: Resend and the other channel (screens/ContactCodeStep.tsx). */
  secondary?: React.ReactNode;
}): React.ReactElement {
  const t = useText();
  const choosing = choice && !hasChallenge ? choice : null;
  const label = choosing
    ? choosing.via === 'whatsapp' ? SEND_CODE_ON_WHATSAPP : t('contact.sendCode')
    : hasChallenge
      ? codeUsedUp
        ? sendNewLabel ?? t(SEND_NEW_CODE_KEY)
        : t('contact.verifyCode')
      : t('contact.sendCode');
  return (
    <>
      {/* The chip intro's rhythm on both screens: a large gap above the buttons, which come in last. */}
      <View style={{ height: spacing.lg }} />
      <StaggerIn delayMs={360}>
        <UiButton
          label={label}
          loading={busy}
          disabled={disabled}
          accessibilityLabel={choosing ? label : accessibilityLabel}
          ref={primaryRef}
          onPress={choosing ? choosing.onSend : onPrimary}
        />
      </StaggerIn>
      {secondary ? (
        <>
          <View style={{ height: spacing.sm }} />
          {secondary}
        </>
      ) : null}

      {!required ? (
        <>
          <View style={{ height: spacing.sm }} />
          <UiButton label={t('contact.skip')} variant="ghost" disabled={busy} onPress={onSkip} />
        </>
      ) : null}

      <View style={{ height: spacing.md }} />
      <ContactFooterNote isEmail={isEmail} />
    </>
  );
}
