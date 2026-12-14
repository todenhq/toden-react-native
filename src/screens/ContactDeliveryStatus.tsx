import React from 'react';
import { View } from 'react-native';

import { spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { Icon } from '../components/Icon';
import { Spinner } from '../components/Spinner';
import { useReduceMotion } from '../components/StaggerIn';
import { statusLook } from '../lib/contact-engine-copy';
import type { DeliveryStatus } from '../lib/contact-engine-answer';
import { useText } from '../i18n/useText';
import { statusAnnounceKey, useFilledAfterSettle, useIosAnnouncement } from './contactAnnounce';

// ---------------------------------------------------------------------------
// The delivery status line under the code field (phone code engine, 4.9.0).
//
// Only what the person must know (owner, 2026-12-10): Core texted the code
// instead of WhatsApp, the code may still arrive, it was not sent, or it has
// expired. Nothing while a code is on its way or sent. A 16px icon then the words, icon plus word and never colour alone:
// the colour sits on the icon, the words stay on the foreground token (4.5:1
// in both themes). Unknown is a muted info icon, not amber, whose warning tone
// falls under 3:1 for an icon on white. The SDK's one spinner while sending
// (never the platform indicator, __tests__/spinner.test.ts); a static timer
// under reduced motion. One line tall from the moment the panel mounts,
// so nothing shifts when the first status lands.
//
// A polite live region on Android; on iOS (no live regions) the words are
// announced once per change of `${codeEpoch}:${statusKey}`, never on a
// rebuild, so a new code is announced even when its status word is the same
// (M5R2-03). The region mounts empty and is filled after the 150 ms settle
// (M5R2-09), and on a new code it empties and refills the same way, so
// TalkBack hears the words as a change instead of skipping a region inserted
// with its text (review A2); the panel stays mounted across a resent code
// (ContactVerificationStep).
// ---------------------------------------------------------------------------

const ICON_SIZE = 16;

export function ContactDeliveryStatus({
  delivery,
  statusKey,
  codeEpoch,
  inline = false,
}: {
  delivery: DeliveryStatus | null;
  statusKey: string | null;
  /** The engine's code epoch: a new code is a new announcement. */
  codeEpoch: number;
  /** Sitting in the row under the boxes, which spaces it (components/ContactCodeEntry.tsx). */
  inline?: boolean;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const reduceMotion = useReduceMotion();
  const text = statusKey ? t(statusKey) : null;
  const filled = useFilledAfterSettle(codeEpoch);
  // Keyed on the code and the status, not the words: a rebuild says nothing.
  useIosAnnouncement(statusAnnounceKey(codeEpoch, statusKey), text);

  const look = statusKey ? statusLook(delivery, statusKey) : null;
  const tint = look?.tone === 'success' ? colors.success : look?.tone === 'error' ? colors.error : colors.textMuted;

  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ minHeight: 20, marginTop: inline ? 0 : spacing.sm, flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}
    >
      {filled && look && text ? (
        <>
          <View
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={{ width: ICON_SIZE, height: 20, justifyContent: 'center', alignItems: 'center' }}
          >
            {look.icon === null && !reduceMotion ? (
              <Spinner size={ICON_SIZE} color={colors.textMuted} />
            ) : (
              <Icon name={look.icon ?? 'timer'} size={ICON_SIZE} color={tint} />
            )}
          </View>
          <UiText variant={inline ? 'bodySmall' : 'bodyMedium'} color={colors.textDark} style={{ flex: 1, lineHeight: 20 }}>
            {text}
          </UiText>
        </>
      ) : null}
    </View>
  );
}
