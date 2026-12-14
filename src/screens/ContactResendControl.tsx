import React from 'react';
import { Pressable, View } from 'react-native';

import { useTheme } from '../components/runtime';
import { radius, spacing } from '../config/theme';
import { UiText } from '../components/Typography';
import { countdownLabel } from '../lib/resend-countdown';
import type { EngineView } from '../lib/contact-engine-view';
import { waitingName } from '../lib/contact-engine-copy';
import { resendControlShape } from '../lib/contact-resend-focus';
import { useText } from '../i18n/useText';
import { useFilledAfterSettle } from './contactAnnounce';
import { UiButton } from '../components/UiButton';

// ---------------------------------------------------------------------------
// The resend control in engine mode (phone code engine, 4.9.0), in place of
// today's Resend link.
//
//   ready      "Resend code", primary colour (nothing when the used-up primary
//              is the same action)
//   waiting    "Resend code in 0:25", muted, tabular figures, not tappable
//   busy       "Resend code", muted, not tappable
//   hidden     the limit or paused note (muted text, `ContactResendNote`), or nothing
//
// One Pressable for every tappable state, so focus is not dropped when a tap
// turns it into a countdown. One label is read per render and used for both
// the words and the name (round 4, A11Y-02): the countdown reads "{label} in
// 0:25" and is named "{label}, not available yet" (`waitingName`), so a
// renamed label leads both; the ticking time is visible text only, because
// TalkBack reads a changing name on the focused node every second. What it
// renders is `resendControlShape`, which also drives the focus hand-off when
// it leaves (M5R2-05). 44pt tall by hit area without changing how it looks.
// ---------------------------------------------------------------------------

export function ContactResendControl({
  view,
  busy,
  onResend,
  pill = false,
}: {
  view: EngineView;
  /** A send, resend or check is in flight. */
  busy: boolean;
  onResend: () => void;
  /** A small bordered pill with the refresh glyph, under the code boxes (user, 2026-12-13). */
  pill?: boolean;
}): React.ReactElement | null {
  const { colors } = useTheme();
  const t = useText();
  const { resend } = view;
  const shape = resendControlShape(view, busy);

  if (shape === 'none') return null;
  if (shape === 'note' && view.resendNoteKey) return <ContactResendNote text={t(view.resendNoteKey)} />;

  const ready = resend === 'ready' && !busy;
  const time = resend === 'countdown' || resend === 'retryWait' ? countdownLabel(view.resendSeconds) : null;
  // One label per render, for the words and the name alike (round 4, A11Y-02).
  const label = t('contact.code.resend');
  const shown = time ? t('contact.delivery.resendIn', { label, time }) : label;

  return (
    <Pressable
      onPress={ready ? onResend : undefined}
      accessibilityRole="button"
      accessibilityLabel={ready ? label : waitingName(label, t)}
      accessibilityState={{ disabled: !ready }}
      hitSlop={8}
      style={pill ? {
        minHeight: 32,
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: spacing.xs,
        paddingHorizontal: spacing.sm,
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: ready ? `${colors.primary}66` : colors.border,
      } : { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}
    >
      {pill ? <PillGlyph color={ready ? colors.primary : colors.textMuted} /> : null}
      <UiText
        variant="bodySmall"
        color={ready ? colors.primary : colors.textMuted}
        style={{ fontWeight: ready ? '600' : '400', fontVariant: ['tabular-nums'] }}
      >
        {/* The ticking time in bold, the words around it as they are (user, 2026-12-13). */}
        {time && shown.includes(time) ? (
          <>
            {shown.slice(0, shown.lastIndexOf(time))}
            <UiText variant="bodySmall" color={colors.textMuted} style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>{time}</UiText>
            {shown.slice(shown.lastIndexOf(time) + time.length)}
          </>
        ) : shown}
      </UiText>
    </Pressable>
  );
}

/**
 * A resend note (limit, paused, the day's budget), said once when it appears
 * (round 4 decision 6, A11Y-03). Android: a polite live region, never an
 * alert, mounted empty and filled after the 150 ms settle, so TalkBack hears
 * it as a change; a different note empties and refills it. iOS has no live
 * regions and hears the announce call instead (screens/useContactEngine.ts).
 */
export function ContactResendNote({ text }: { text: string }): React.ReactElement {
  const { colors } = useTheme();
  const filled = useFilledAfterSettle(text);
  return (
    <View accessibilityLiveRegion="polite" style={{ flexShrink: 1 }}>
      {filled ? (
        <UiText variant="bodySmall" color={colors.textMuted} style={{ textAlign: 'right' }}>
          {text}
        </UiText>
      ) : null}
    </View>
  );
}

/**
 * The same control as an outline button, for the code screen's actions row
 * (screens/ContactCodeStep.tsx): "Resend code in 0:25" while it waits,
 * disabled and named "{label}, not available yet" so the name never ticks,
 * then "Resend code". The note shapes and `none` are as above.
 */
export function ContactResendButton({
  view,
  busy,
  onResend,
}: {
  view: EngineView;
  busy: boolean;
  onResend: () => void;
}): React.ReactElement | null {
  const t = useText();
  const shape = resendControlShape(view, busy);
  if (shape === 'none') return null;
  if (shape === 'note') return view.resendNoteKey ? <ContactResendNote text={t(view.resendNoteKey)} /> : null;
  const ready = view.resend === 'ready' && !busy;
  const time = view.resend === 'countdown' || view.resend === 'retryWait' ? countdownLabel(view.resendSeconds) : null;
  const label = t('contact.code.resend');
  return (
    <UiButton
      variant="outline"
      label={time ? t('contact.delivery.resendIn', { label, time }) : label}
      accessibilityLabel={ready ? label : waitingName(label, t)}
      disabled={!ready}
      onPress={onResend}
    />
  );
}

/**
 * The pill's refresh glyph. Loaded when drawn, so the suites that render the
 * plain control without the icon set (its SVG needs a native Touchable) keep
 * loading this module.
 */
function PillGlyph({ color }: { color: string }): React.ReactElement {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Icon } = require('../components/Icon') as typeof import('../components/Icon');
  return <Icon name="refresh-ccw" size={14} color={color} />;
}
