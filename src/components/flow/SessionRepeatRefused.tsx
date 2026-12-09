import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';

import { pendingTrack, repeatRefusalScreenCopy, type RepeatRefusal } from '../../lib/repeat-refusal';
import { radius, spacing } from '../../config/theme';
import { useTheme } from '../runtime';
import { Icon, type IconName } from '../Icon';
import { UiText } from '../Typography';
import { UiButton } from '../UiButton';
import { StaggerIn, useReduceMotion } from '../StaggerIn';
import { MilestoneTrack, type Milestone } from '../MilestoneTrack';
import { Badge } from '../../screens/SubmittedBadge';
import { VerificationSheet } from '../VerificationSheet';
import { useText } from '../../i18n/useText';

/**
 * The workflow refused this run as a repeat (lib/repeat-refusal.ts). Drawn as
 * one of the flow's finished screens, not an error: the success screen's badge,
 * heading and staggered entrance, with Close anchored at the bottom.
 *
 * Already verified is a success. Still being checked is neutral, in the org's
 * own primary colour, and shows where the earlier verification is (received,
 * being checked now, then the result), so the person can see there is nothing
 * to redo. The title says the outcome in words, so colour is never the only
 * signal. The consumer is told through `onError` by the flow.
 */
export function SessionRepeatRefused({
  refusal,
  onClose,
}: {
  refusal: RepeatRefusal;
  onClose: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const { title, body, tone } = repeatRefusalScreenCopy(refusal, t);
  const verified = tone === 'success';
  const fg = verified ? colors.success : colors.primary;
  const icons: IconName[] = ['check', 'search', 'bell-ring'];
  const track: Milestone[] = pendingTrack(t).map((m, i) => ({
    ...m,
    icon: icons[i]!,
    state: i === 1 ? 'active' : 'ahead',
  }));

  return (
    <VerificationSheet title="" onClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'space-between' }}>
        <View style={{ alignItems: 'center', marginBottom: spacing.lg }}>
          <View style={{ height: spacing.xl }} />
          <StaggerIn>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {verified ? (
                <Badge bg={colors.successBg} border={`${fg}4D`}>
                  <Icon name="check" size={44} color={fg} />
                </Badge>
              ) : (
                <CheckingBadge color={fg} />
              )}
            </View>
          </StaggerIn>
          <View style={{ height: spacing.lg }} />
          <StaggerIn delayMs={200}>
            <UiText variant="heading1" style={{ textAlign: 'center' }} accessibilityRole="header">
              {title}
            </UiText>
          </StaggerIn>
          <View style={{ height: spacing.sm }} />
          <StaggerIn delayMs={320}>
            <UiText
              variant="bodyMedium"
              color={colors.textSecondary}
              style={{ textAlign: 'center', maxWidth: 340, lineHeight: 22 }}
            >
              {body}
            </UiText>
          </StaggerIn>
          {verified ? null : (
            <View style={{ alignSelf: 'stretch' }}>
            <StaggerIn delayMs={440}>
              <View
                style={{
                  marginTop: spacing.lg,
                  borderWidth: 1,
                  borderColor: `${colors.primary}26`,
                  backgroundColor: `${colors.primary}0A`,
                  borderRadius: radius.md,
                }}
              >
                <MilestoneTrack milestones={track} nodeSize={32} />
              </View>
            </StaggerIn>
            </View>
          )}
        </View>
        <StaggerIn delayMs={600}>
          <UiButton label={t('common.close')} onPress={onClose} />
        </StaggerIn>
      </View>
    </VerificationSheet>
  );
}

const BADGE = 88;

/**
 * The still-being-checked badge: the identity card being looked at, with a
 * progress arc turning slowly around the ring so the screen reads as work in
 * progress rather than a stopped state. One turn every 1.6 s, linear; with
 * reduced motion the arc stays still. Decorative: hidden from screen readers
 * by the caller, since the title says the same in words.
 */
function CheckingBadge({ color }: { color: string }): React.ReactElement {
  const reduceMotion = useReduceMotion();
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) return undefined;
    const loop = Animated.loop(
      Animated.timing(turn, { toValue: 1, duration: 1600, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, turn]);
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <View style={{ width: BADGE, height: BADGE }}>
      <Badge bg={`${color}14`} border={`${color}26`}>
        <Icon name="id-card" size={40} color={color} />
      </Badge>
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          borderRadius: radius.full,
          borderWidth: 2,
          borderColor: 'transparent',
          borderTopColor: color,
          borderRightColor: color,
          transform: [{ rotate }],
        }}
      />
    </View>
  );
}
