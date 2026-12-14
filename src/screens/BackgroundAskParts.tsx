import React from 'react';
import { StyleSheet, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { Icon, type IconName } from '../components/Icon';
import type { AllowSteps } from '../presence/background-allow-steps';
import { useText } from '../i18n/useText';
import type { TextFn } from '../i18n/types';

// The pieces of the "allow all the time" screen. Mirrors the Flutter SDK's
// widgets/background_ask_parts.dart; keep the two in lockstep.

export interface AskReason {
  icon: IconName;
  title: string;
  caption: string;
  /** Already done: a check in place of the icon (the chip intro's photo page). */
  done?: boolean;
  /** When it happens, small above the title ("Today", "Then"): the success
   *  screen's address check, where the steps are a timeline. */
  stage?: string;
  /** A glyph that is not an Icon name (the WhatsApp mark), drawn in the tile in place of `icon`. */
  glyph?: React.ReactNode;
  /** An action at the row's end (the code screen's Change). The row is then not one
   *  accessible element: its words are, and the action is reached on its own. */
  trailing?: React.ReactNode;
}

/**
 * An icon in two soft rings. The radar (the area around the address being
 * watched) by default; the chip intro (nfc/NfcIntro.tsx) shows the NFC phone.
 */
export function AskHero({ icon = 'radar', glyph }: { icon?: IconName; glyph?: React.ReactNode } = {}): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: 76,
        height: 76,
        borderRadius: radius.full,
        backgroundColor: `${colors.primary}14`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: radius.full,
          backgroundColor: `${colors.primary}2E`,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {glyph ?? <Icon name={icon} size={26} color={colors.primary} />}
      </View>
    </View>
  );
}

/** A reason read aloud as one line: its place, stage, title and caption, and whether it is done. */
function reasonLabel(r: AskReason, place: number | null, t: TextFn): string {
  const vars = { stage: r.stage, title: r.title, caption: r.caption };
  const row = t(r.stage ? 'address.ask.row.stage' : 'address.ask.row', vars);
  const done = r.done ? t('address.ask.row.done', { row }) : row;
  return place === null ? done : t('address.ask.row.numbered', { number: place, row: done });
}

/** The reasons as one grouped card, so they read as a single answer. */
export function AskReasons({
  reasons,
  numbered = false,
}: {
  reasons: AskReason[];
  /** Wear each row's place on its tile: the order is the point (the address
   *  intro's three steps; user, 2026-12-02). */
  numbered?: boolean;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  return (
    <View style={{ borderRadius: radius.lg, backgroundColor: colors.surfaceSoft, overflow: 'hidden' }}>
      {reasons.map((r, i) => (
        <View
          key={r.title}
          accessible={!r.trailing}
          accessibilityLabel={r.trailing ? undefined : reasonLabel(r, numbered ? i + 1 : null, t)}
          style={{
            flexDirection: 'row',
            gap: spacing.md,
            alignItems: 'center',
            padding: spacing.md,
            borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth,
            borderTopColor: colors.border,
          }}
        >
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: radius.full,
              backgroundColor: r.done ? `${colors.success}24` : `${colors.primary}24`,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {r.glyph && !r.done ? r.glyph : <Icon name={r.done ? 'badge-check' : r.icon} size={20} color={r.done ? colors.success : colors.primary} />}
            {numbered ? (
              <View
                importantForAccessibility="no"
                style={{
                  position: 'absolute',
                  end: -5,
                  top: -5,
                  width: 20,
                  height: 20,
                  borderRadius: radius.full,
                  borderWidth: 2,
                  borderColor: colors.surfaceSoft,
                  backgroundColor: colors.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <UiText
                  variant="bodySmall"
                  color={colors.onPrimary}
                  style={{ fontSize: 10, lineHeight: 12, fontWeight: '700', fontVariant: ['tabular-nums'] }}
                >
                  {i + 1}
                </UiText>
              </View>
            ) : null}
          </View>
          <View
            style={{ flex: 1 }}
            {...(r.trailing ? { accessible: true, accessibilityLabel: reasonLabel(r, numbered ? i + 1 : null, t) } : {})}
          >
            {r.stage ? (
              <UiText
                variant="bodySmall"
                color={r.done ? colors.success : colors.textSecondary}
                style={{ fontSize: 12, lineHeight: 16, fontWeight: '600', marginBottom: 1 }}
              >
                {r.stage}
              </UiText>
            ) : null}
            <UiText variant="heading3">{r.title}</UiText>
            <UiText variant="bodySmall" color={colors.textSecondary} style={{ marginTop: 2 }}>
              {r.caption}
            </UiText>
          </View>
          {r.trailing ?? null}
        </View>
      ))}
    </View>
  );
}

/**
 * What the phone will ask next and the words to tap. The prompt is roughly a
 * one-time chance, so this is an instruction, not a footnote. It shares the
 * reasons' row shape and draws no options: anything resembling a control here
 * reads as a choice to make on this screen.
 */
export function AskNextStep({ steps }: { steps: AllowSteps }): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  return (
    <View
      accessible
      accessibilityLabel={t('presence.allowSteps.label', { lead: steps.lead, tap: steps.tap })}
      style={{
        flexDirection: 'row',
        gap: spacing.md,
        alignItems: 'center',
        padding: spacing.md,
        borderRadius: radius.lg,
        backgroundColor: `${colors.primary}1A`,
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: radius.full,
          backgroundColor: `${colors.primary}2E`,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="smartphone" size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <UiText variant="bodySmall" color={colors.textSecondary}>
          {steps.lead}
        </UiText>
        <UiText variant="heading3" style={{ marginTop: 2 }}>
          {steps.tap}
        </UiText>
      </View>
    </View>
  );
}
