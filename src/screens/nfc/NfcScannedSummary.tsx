import React from 'react';
import { StyleSheet, View } from 'react-native';

import { radius, spacing } from '../../config/theme';
import { useTheme } from '../../components/runtime';
import { UiText } from '../../components/Typography';
import { Icon, type IconName } from '../../components/Icon';
import type { MrzScan } from '../../mrz/parse';
import { useText } from '../../i18n/useText';

// ---------------------------------------------------------------------------
// The document's details, shown back for checking against the printed page:
// before the read what the camera read, after it what the chip holds.
//
// Name and document number only, 1:1 with the Flutter SDK's NfcScannedSummary:
// they are what a person checks; the dates were noise on a screen whose job is
// "is this the right document, yes or no".
//
// Drawn as the chip intro's grouped card (BackgroundAskParts AskReasons; user,
// 2026-12-02): one soft card, a round tinted tile leading each row, a hairline
// between rows, so the step's screens read as one. Each row says its label
// above its value, and is one item to a screen reader ("Name, ...").
// ---------------------------------------------------------------------------

function Row({
  icon,
  label,
  value,
  first,
  figures = false,
}: {
  icon: IconName;
  label: string;
  value: string;
  first: boolean;
  /** Evenly spaced figures, to check a number digit by digit. */
  figures?: boolean;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  return (
    <View
      accessible
      accessibilityLabel={t('nfc.summary.rowAccessibility', { label, value })}
      style={{
        flexDirection: 'row',
        gap: spacing.md,
        alignItems: 'center',
        padding: spacing.md,
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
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
        <Icon name={icon} size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <UiText variant="bodySmall" color={colors.textSecondary}>
          {label}
        </UiText>
        <UiText
          variant="heading3"
          style={[{ marginTop: 2 }, figures ? { letterSpacing: 1, fontVariant: ['tabular-nums'] } : null]}
        >
          {value}
        </UiText>
      </View>
    </View>
  );
}

export function NfcScannedSummary({
  scan,
  source = 'camera',
}: {
  scan: MrzScan;
  /** Where the details came from: the photo page before the read, the chip after. */
  source?: 'camera' | 'chip';
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const name = [scan.firstName, scan.lastName].filter(Boolean).join(' ');
  const rows: Array<{ icon: IconName; label: string; value: string; figures?: boolean }> = [
    ...(name ? [{ icon: 'user' as const, label: source === 'chip' ? t('nfc.summary.nameOnChip') : t('nfc.summary.name'), value: name }] : []),
    { icon: 'id-card', label: t('nfc.summary.documentNumber'), value: scan.documentNumber, figures: true },
  ];
  return (
    <View
      style={{
        alignSelf: 'stretch',
        borderRadius: radius.lg,
        backgroundColor: colors.surfaceSoft,
        overflow: 'hidden',
      }}
    >
      {rows.map((row, i) => (
        <Row key={row.label} first={i === 0} {...row} />
      ))}
    </View>
  );
}
