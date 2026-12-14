import React from 'react';
import { Pressable } from 'react-native';

import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { radius, spacing } from '../config/theme';
/**
 * The same small pill for a plain resend (the legacy path, no engine): the
 * refresh glyph and "Resend code", at the start edge under the code boxes.
 */
export function ResendPill({ label, disabled, onPress, glyph = 'refresh' }: {
  label: string;
  disabled: boolean;
  onPress: () => void;
  /** The leading glyph: refresh for Resend, the channel's own for switching (SMS bubble, WhatsApp mark). */
  glyph?: 'refresh' | 'sms' | 'whatsapp';
}): React.ReactElement {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      hitSlop={8}
      style={{
        minHeight: 32,
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: spacing.xs,
        paddingHorizontal: spacing.sm,
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: disabled ? colors.border : `${colors.primary}66`,
      }}
    >
      <PillGlyph glyph={glyph} color={disabled ? colors.textMuted : colors.primary} />
      <UiText variant="bodySmall" color={disabled ? colors.textMuted : colors.primary} style={{ fontWeight: disabled ? '400' : '600' }}>
        {label}
      </UiText>
    </Pressable>
  );
}

/** The refresh glyph, loaded when drawn (see ContactResendControl's PillGlyph). */
function PillGlyph({ glyph, color }: { glyph: 'refresh' | 'sms' | 'whatsapp'; color: string }): React.ReactElement {
  if (glyph === 'whatsapp') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { WhatsAppIcon } = require('../components/WhatsAppIcon') as typeof import('../components/WhatsAppIcon');
    return <WhatsAppIcon size={14} color={color} />;
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Icon } = require('../components/Icon') as typeof import('../components/Icon');
  return <Icon name={glyph === 'sms' ? 'message-square' : 'refresh-ccw'} size={14} color={color} />;
}
