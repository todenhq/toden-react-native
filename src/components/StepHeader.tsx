import React, { useSyncExternalStore } from 'react';
import { View } from 'react-native';

import { spacing } from '../config/theme';
import type { SupportedCountry } from '../types/config';
import { useTheme } from './runtime';
import { UiText } from './Typography';
import { GlassIconButton } from './GlassIconButton';
import { FlagMark } from './CountryFlag';
import { engineHeadingOn, stepHeadingFrame, subscribeEngineHeading } from '../lib/step-heading';
import { useText } from '../i18n/useText';

// Step title row, laid out like the Flutter SDK's StepHeader: optional back
// button, title (heading2) + optional country flag, then an optional
// description below (indented to align under the title when a back button is
// present). The title is a plain Text, as in 4.5.0; only the contact step in
// engine mode wraps it in a header-role view (lib/step-heading.ts).

// Back button width + gap. Kept in step with BACK_SIZE below: it indents the
// description so it starts under the title rather than under the button.
const BACK_SIZE = 40;
const BACK_FOOTPRINT = BACK_SIZE + spacing.sm;

// One line of heading2 (fontSize 20). The flag is centred inside a box of this
// height so it lands on the first line whether the title wraps or not.
const FLAG_LINE_HEIGHT = 26;

export interface StepHeaderProps {
  title: string;
  description?: string | null;
  onBack?: (() => void) | null;
  country?: SupportedCountry | null;
}

export function StepHeader({ title, description, onBack, country }: StepHeaderProps): React.ReactElement {
  const { colors } = useTheme();
  const frame = stepHeadingFrame(useSyncExternalStore(subscribeEngineHeading, engineHeadingOn));
  const titleText = (
    <UiText variant="heading2" numberOfLines={2} style={frame ? undefined : { flexShrink: 1 }}>
      {title}
    </UiText>
  );
  const t = useText();
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {onBack ? (
          <View style={{ marginEnd: spacing.sm }}>
            {/* Same 40pt footprint as the theme/close chrome above it — a
                smaller glass circle here read as a different class of control,
                and 28pt was under the 44pt minimum touch target even with
                hitSlop. */}
            <GlassIconButton
              icon="back"
              onPress={onBack}
              size={BACK_SIZE}
              iconSize={22}
              accessibilityLabel={t('general.header.back')}
            />
          </View>
        ) : null}
        {/* `flex-start`, not `center`. A long document name wraps to two lines
            on a small screen ("Capture Your Permanent Voter's Card" does at
            360dp), and centring the flag against the whole block floated it in
            the gap between the lines, attached to neither. Anchored to the top
            it reads as a marker on the title, wherever the text wraps.
            Seen on a Galaxy S24. */}
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-start' }}>
          {frame ? (
            // Contact step, engine mode: a header-role view, so a screen reader
            // reads it as the heading and the focus hand-off has a fallback
            // target (round 5, F6; gated in round 6, decision 1).
            <View {...frame} style={{ flexShrink: 1 }}>
              {titleText}
            </View>
          ) : (
            titleText
          )}
          {country ? (
            // The flag box is the height of one line of heading2, with the flag
            // centred in it — so it sits on the first line's optical centre
            // rather than its top edge, and does not have to be re-nudged if
            // the type scale moves.
            <View
              style={{
                marginStart: spacing.sm,
                height: FLAG_LINE_HEIGHT,
                justifyContent: 'center',
              }}
            >
              {/* Ringed in the flag's own colour, as the country lists draw it (2026-12-01). */}
              <FlagMark country={country} size={28} />
            </View>
          ) : null}
        </View>
      </View>
      {description ? (
        <UiText
          variant="bodyMedium"
          color={colors.textSecondary}
          style={{ marginTop: spacing.xs, marginStart: onBack ? BACK_FOOTPRINT : 0 }}
        >
          {description}
        </UiText>
      ) : null}
    </View>
  );
}
