import React, { useRef, useState } from 'react';
import { AccessibilityInfo, Platform, View, findNodeHandle } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { Icon } from '../components/Icon';
import { UiButton } from '../components/UiButton';
import { AskReasons } from './BackgroundAskParts';
import { WhatsAppIcon } from '../components/WhatsAppIcon';
import { FloatingSheet } from '../components/glass/FloatingSheet';
import { SheetBody, SheetCard, SheetIntro, SheetRow } from '../components/SheetParts';
import { channelLabel, type PhoneOtpChannel } from '../config/contact';
import { tapHaptic } from '../services/haptics';
import { useText } from '../i18n/useText';
import type { TextFn } from '../i18n/types';

// ---------------------------------------------------------------------------
// "Send the code by WhatsApp, Change" (user decision 2026-12-13): one row
// under the phone number naming the channel the code goes by, WhatsApp by
// default whenever Core serves it. Drawn as one row of the code screen's
// grouped card (AskReasons, user 2026-12-13): the channel's glyph in its
// tile, "Send the code by" over the channel's name and its line, and a ghost
// Change. It shows only when the number's country is offered more than one
// channel. Change
// opens the house sheet (pinned bar, hero, title, line) listing ONLY the
// channels Core serves, one row each with the selected one tinted and ticked,
// as a radio group; a pick sets the channel, closes the sheet and puts focus
// back on the row, which now says the new channel. The main button carries
// the consent (screens/ContactActions.tsx). Mirrors the web SDK's
// ContactSendByRow and Flutter's contact_send_by_row.dart.
// ---------------------------------------------------------------------------

/** How long the sheet takes to leave on Android, which reports no dismissal. */
const SHEET_CLOSE_MS = 320;

/** The line under each channel's name in the sheet, by its text key. */
const HINTS: Record<PhoneOtpChannel, string> = {
  sms: 'contact.channel.smsHint',
  whatsapp: 'contact.channel.whatsappNeeded',
};

/** The row's spoken name: the label, the channel, and that it changes. */
export function sendByRowName(via: PhoneOtpChannel, t: TextFn): string {
  return t('contact.sendBy.rowName', { channel: channelLabel(via, t) });
}

/** The channel's glyph in a 40pt round tile tinted in the brand colour. */
function ChannelTile({ channel }: { channel: PhoneOtpChannel }): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: radius.full,
        backgroundColor: `${colors.primary}24`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {channel === 'whatsapp' ? (
        <WhatsAppIcon size={20} color={colors.primary} />
      ) : (
        <Icon name="message-square" size={20} color={colors.primary} />
      )}
    </View>
  );
}

export function ContactSendByRow({
  offered,
  via,
  disabled,
  onPick,
}: {
  /** The channels Core serves for the number, WhatsApp first (config/whatsapp-optin.ts phoneChannelsFor). */
  offered: PhoneOtpChannel[];
  via: PhoneOtpChannel;
  disabled?: boolean;
  onPick: (channel: PhoneOtpChannel) => void;
}): React.ReactElement | null {
  const { colors } = useTheme();
  const t = useText();
  const [open, setOpen] = useState(false);
  const rowRef = useRef<View>(null);
  // Focus waits for the sheet to be gone: iOS reports it, Android does not.
  const focusPending = useRef(false);
  const focusRow = (): void => {
    const node = rowRef.current ? findNodeHandle(rowRef.current) : null;
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
  };
  const onDismiss = (): void => {
    if (!focusPending.current) return;
    focusPending.current = false;
    focusRow();
  };
  if (offered.length < 2) return null;

  const choose = (channel: PhoneOtpChannel): void => {
    tapHaptic();
    setOpen(false);
    if (Platform.OS === 'ios') focusPending.current = true;
    else setTimeout(focusRow, SHEET_CLOSE_MS);
    if (channel !== via) onPick(channel);
  };

  return (
    <View>
      {/* One row of the code screen's grouped card (BackgroundAskParts AskReasons): the
          channel's glyph in its tile, "Send the code by" over the channel's name and its line,
          and Change at the end, named "Send the code by WhatsApp, change". */}
      <AskReasons
        reasons={[
          {
            icon: via === 'whatsapp' ? 'message-circle' : 'message-square',
            glyph: via === 'whatsapp' ? <WhatsAppIcon size={20} color={colors.primary} /> : undefined,
            stage: t('contact.sendBy.label'),
            title: channelLabel(via, t),
            caption: t(HINTS[via]),
            trailing: (
              <UiButton
                ref={rowRef}
                variant="ghost"
                fullWidth={false}
                label={t('contact.sendBy.change')}
                accessibilityLabel={sendByRowName(via, t)}
                disabled={disabled}
                onPress={() => setOpen(true)}
              />
            ),
          },
        ]}
      />
      <FloatingSheet visible={open} onClose={() => setOpen(false)} onDismiss={onDismiss}>
        <SendBySheetBody offered={offered} via={via} onChoose={choose} />
      </FloatingSheet>
    </View>
  );
}

/** The sheet's body: the hero and title, then one radio row per channel Core serves. */
export function SendBySheetBody({
  offered,
  via,
  onChoose,
}: {
  offered: PhoneOtpChannel[];
  via: PhoneOtpChannel;
  onChoose: (channel: PhoneOtpChannel) => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const title = t('contact.sendBy.label');
  return (
    <SheetBody>
      <View style={{ marginBottom: spacing.lg }}>
        <SheetIntro icon="message-square" title={title} description={t('contact.sendBy.sheetBody')} />
      </View>
      <SheetCard accessibilityRole="radiogroup" accessibilityLabel={title}>
        {offered.map((channel, i) => {
          const selected = channel === via;
          return (
            <SheetRow
              key={channel}
              first={i === 0}
              leading={<ChannelTile channel={channel} />}
              title={channelLabel(channel, t)}
              caption={t(HINTS[channel])}
              selected={selected}
              accessibilityRole="radio"
              trailing={selected ? <Icon name="check" size={20} color={colors.primary} /> : null}
              onPress={() => onChoose(channel)}
            />
          );
        })}
      </SheetCard>
    </SheetBody>
  );
}
