import React, { useEffect, useRef } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme } from './runtime';
import { UiText } from './Typography';
import { UiButton } from './UiButton';
import { Icon } from './Icon';
import { primerWords, type ReadyContent } from './readyPrimerContent';
import { useStockText, useText } from '../i18n/useText';

// ---------------------------------------------------------------------------
// "Here's what happens next" — shown once before a capture step opens the
// camera.
//
// It exists because the camera used to appear unannounced: a user who does not
// know their ID or their face is about to be photographed fumbles the first
// attempt, and a retake costs more than a sentence of warning.
//
// It sits BEFORE the camera-permission primer: first what we are about to do,
// then the OS prompt. Two asks in a row, each with a reason, never a surprise.
//
// A port of the Flutter SDK's ReadyPrimer and the web SDK's — same single-column
// shape (one hero, at most three expectations, one primary action) and the same
// copy, so the flow reads identically whichever SDK an org embeds.
//
// The hero is a picture of the step itself where the step has one (the
// liveness camera's window with a cartoon person in it, the document being
// scanned), else the glyph with its ring. Whatever moves there is the ONLY
// looping element on the screen; more than one competing animation reads as
// noise.
// ---------------------------------------------------------------------------

export function ReadyPrimer({
  content,
  hero,
  onReady,
  buttonLabel,
}: {
  content: ReadyContent;
  /** A picture of the step itself, shown in place of the glyph. */
  hero?: React.ReactNode;
  onReady: () => void;
  buttonLabel?: string;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const stock = useStockText();
  const { title, body, checklist } = primerWords(content, t, stock);
  // The liveness picture stands on the page by itself; a glyph keeps the
  // tinted box, which gives it something to sit on, and so does the
  // document's picture (heroBoxed).
  const boxed = !hero || content.heroBoxed === true;

  return (
    // TOP-ALIGNED, like the web and Flutter. The sheet body guarantees the
    // child at least the viewport height, so centring parked the whole primer
    // in the middle and left a dead band under the step indicator.
    <ScrollView
      // The button at the foot of the sheet, as the step's other screens have
      // it (redesign 2026-12-02); the content scrolls above it when it must.
      contentContainerStyle={{ paddingVertical: spacing.md, flexGrow: 1 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Hero — matches the permission primer's icon treatment so the two
          screens read as one sequence rather than two different designs. */}
      <View
        style={
          boxed
            ? {
                paddingHorizontal: hero ? 16 : 24,
                paddingVertical: hero ? 24 : 36,
                backgroundColor: `${colors.primary}0D`, // 5%
                borderWidth: 1,
                borderColor: `${colors.primary}26`, // 15%
                borderRadius: radius.lg,
                alignItems: 'center',
              }
            : // No side padding: the document's picture spans the column, as the
              // card and the button under it do.
              { paddingTop: 8, paddingBottom: 4, alignItems: 'center' }
        }
      >
        {hero ?? (
          <View style={{ width: 80, height: 80, alignItems: 'center', justifyContent: 'center' }}>
            <PulseRing color={colors.primary} />
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 32,
                backgroundColor: `${colors.primary}26`, // 15%
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name={content.icon} size={28} color={colors.primary} />
            </View>
          </View>
        )}

        {title || body ? <View style={{ height: spacing.md }} /> : null}
        {title ? (
          <UiText variant="heading3" style={{ textAlign: 'center' }}>
            {title}
          </UiText>
        ) : null}
        {title && body ? <View style={{ height: 6 }} /> : null}
        {body ? (
          <UiText variant="bodySmall" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {body}
          </UiText>
        ) : null}
      </View>

      <View style={{ height: 20 }} />

      {/* Expectations, as one grouped card (the chip intro's, BackgroundAskParts
          AskReasons; redesign 2026-12-02): a round tinted tile leading each
          row, a hairline between rows, the words at full contrast. */}
      {checklist.length > 0 ? (
        <View style={{ borderRadius: radius.lg, backgroundColor: colors.surfaceSoft, overflow: 'hidden' }}>
          {checklist.map((item, i) => (
            <View
              key={i}
              accessible
              accessibilityLabel={item.label}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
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
                  backgroundColor: `${colors.primary}24`,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name={item.icon} size={20} color={colors.primary} />
              </View>
              <UiText variant="bodyMedium" color={colors.textDark} style={{ flex: 1 }}>
                {item.label}
              </UiText>
            </View>
          ))}
        </View>
      ) : null}

      <View style={{ flex: 1, minHeight: spacing.lg }} />
      {/* One primary action. UiButton already clears the 44pt minimum. */}
      <UiButton label={buttonLabel ?? t('primer.readyButton')} onPress={onReady} />
    </ScrollView>
  );
}

/** The web's `animate-pulse-ring` — a ring that expands and fades behind the glyph. */
function PulseRing({ color }: { color: string }): React.ReactElement {
  const t = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(t, {
        toValue: 1,
        duration: 2000,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [t]);

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: 64,
        height: 64,
        borderRadius: 32,
        borderWidth: 2,
        borderColor: color,
        opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
        transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }],
      }}
    />
  );
}
