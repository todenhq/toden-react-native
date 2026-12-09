import React from 'react';
import { Pressable, View } from 'react-native';

import { radius, spacing } from '../../config/theme';
import { useTheme } from '../../components/runtime';
import { Icon } from '../../components/Icon';
import { UiText } from '../../components/Typography';
import { LineReveal, LineSkeleton } from '../../components/LineSkeleton';
import { detailCount } from './DetailsSheet';
import { useText } from '../../i18n/useText';

/**
 * What the pin currently says, and the way into the details sheet.
 *
 * The line is the composed one (displayAddressLine), the same string the review
 * step heads its card with, so the applicant confirms exactly what they were
 * shown here.
 */
export function PinSummaryRow({
  line,
  labelling,
  values,
  disabled,
  onPress,
}: {
  /** The composed line; '' while the pin has no readable address yet, and
   *  null when no pin has been placed at all. */
  line: string | null;
  /** A reverse geocode is out, so '' means "coming" rather than "none". */
  labelling: boolean;
  values: Parameters<typeof detailCount>[0];
  disabled: boolean;
  onPress: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const count = detailCount(values);
  // Three states, and none of them is a coordinate pair: no pin at all, a pin
  // whose address is still being read (a skeleton line at the text's own
  // height, so nothing moves when the words land), and a pin the geocoder had
  // no address for.
  const pending = line === '' && labelling;
  const title = line === null ? t('address.pin.noPin') : line || t('address.line.unavailable');

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.md - 2,
        paddingVertical: spacing.sm + 4,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radius.md,
        backgroundColor: colors.backgroundSecondary,
      }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        {pending ? (
          <LineSkeleton label={t('address.line.pending')} variant="bodyMedium" textStyle={{ fontWeight: '600' }} />
        ) : (
          <LineReveal key={title}>
            <UiText
              variant="bodyMedium"
              style={{ fontWeight: '600' }}
              color={line ? undefined : colors.textSecondary}
              numberOfLines={1}
            >
              {title}
            </UiText>
          </LineReveal>
        )}
        <UiText variant="bodySmall" color={colors.textSecondary} numberOfLines={1}>
          {count > 0
            ? t(count === 1 ? 'address.pin.detailsAdded.one' : 'address.pin.detailsAdded.other', { count })
            : t('address.pin.detailsHint')}
        </UiText>
      </View>

      <Pressable
        onPress={disabled ? undefined : onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={t('address.pin.editDetails')}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.xs + 2,
          height: 36,
          paddingHorizontal: spacing.sm + 4,
          borderRadius: radius.xs,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: pressed ? colors.primary50 : colors.background,
          opacity: disabled ? 0.5 : 1,
        })}
      >
        <Icon name="pencil-line" size={14} color={colors.primary} />
        <UiText variant="bodyMedium" color={colors.primary} style={{ fontWeight: '600' }}>
          {t('address.pin.editDetails')}
        </UiText>
      </Pressable>
    </View>
  );
}
