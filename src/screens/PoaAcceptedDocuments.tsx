import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { Icon, type IconName } from '../components/Icon';
import { useText } from '../i18n/useText';
import { useFlowLanguage } from '../i18n/useFlowLanguage';
import { poaKindDays, poaKindSummary, poaPeriodLabel } from '../lib/poa-subtypes';
import type { PoaDocumentType, ProofOfAddressConfig } from '../types/workflow';

// ---------------------------------------------------------------------------
// The document kind: one row per kind with its documents in a short phrase
// and how recent it must be. The applicant picks the KIND; which document
// within it they uploaded (a water bill, a lease) the server's reader
// recognises (user decision 2026-11-07). One kind is picked because one
// document is uploaded: a radio group, a radio at each row's end and the
// chosen row lightly tinted. Locked once a file is attached, so the kind cannot drift
// from the document already uploaded. No heading: the kinds' names say what
// the choice is.
//
// Calmer since 2026-12-02: no bar along the chosen row (the radio says it),
// a standard 20pt radio, readable sizes, and how recent a kind must be shown
// only where it differs from the step's own sentence ("issued within the last
// 90 days"), so five rows no longer repeat "3 months". Restored the same day
// on every row, as a small tinted chip under the examples (user).
//
// The org's own name for the 'other' kind stands alone, without the generic
// documents under it: "Council tax letter" is not an insurance policy.
// Mirrors the web SDK's steps/PoaAcceptedDocuments.tsx.
// ---------------------------------------------------------------------------

/** One glyph per kind, the SAME names the web and Flutter maps carry. */
export const POA_TYPE_ICONS: Record<PoaDocumentType, IconName> = {
  utility_bill: 'zap',
  bank_statement: 'landmark',
  tenancy_agreement: 'house',
  government_document: 'stamp',
  other: 'file-text',
};

export function PoaAcceptedDocuments({
  kinds,
  value,
  onChange,
  disabled,
  poa,
  labelFor,
  otherLabel,
}: {
  kinds: PoaDocumentType[];
  value: PoaDocumentType;
  onChange: (kind: PoaDocumentType) => void;
  disabled?: boolean;
  poa: ProofOfAddressConfig | undefined;
  labelFor: (kind: PoaDocumentType) => string;
  otherLabel: string | null;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const { code: language } = useFlowLanguage();
  // Drawn as the chip intro's grouped card (BackgroundAskParts AskReasons;
  // user, 2026-12-02): one soft card, a round tinted tile leading each row
  // with the kind's glyph, a hairline between rows; the radio at the row's
  // end, and the chosen row lightly tinted.
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('proofOfAddress.documentType')}
      style={{ borderRadius: radius.lg, backgroundColor: colors.surfaceSoft, overflow: 'hidden' }}
    >
      {kinds.map((kind, i) => {
        const checked = kind === value;
        const summary =
          kind === 'other' && otherLabel ? null : poaKindSummary(kind, poa?.documentSubtypes, t, language);
        const period = poaPeriodLabel(poaKindDays(poa, kind), t);
        return (
          <Pressable
            key={kind}
            onPress={() => onChange(kind)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ checked, disabled: Boolean(disabled) }}
            accessibilityLabel={[labelFor(kind), summary, period].filter(Boolean).join(', ')}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              padding: spacing.md,
              borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth,
              borderTopColor: colors.border,
              backgroundColor: checked || pressed ? `${colors.primary}14` : 'transparent',
              opacity: disabled && !checked ? 0.5 : 1,
            })}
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
              <Icon name={POA_TYPE_ICONS[kind]} size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              {/* How recent it must be rides on the name's own line (user,
                  2026-12-02): a chip under the examples made every row taller.
                  A small calendar and the period in the brand's colour, no
                  fill; it wraps under a long name rather than squeezing it. */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 2 }}>
                <UiText variant="heading3">{labelFor(kind)}</UiText>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Icon name="calendar" size={12} color={colors.primary} />
                  <UiText
                    variant="bodySmall"
                    color={colors.primary}
                    style={{ fontSize: 12, lineHeight: 16, fontWeight: '600', fontVariant: ['tabular-nums'] }}
                  >
                    {period}
                  </UiText>
                </View>
              </View>
              {summary ? (
                <UiText variant="bodySmall" color={colors.textSecondary} numberOfLines={2} style={{ marginTop: 2 }}>
                  {summary}
                </UiText>
              ) : null}
            </View>
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                borderWidth: 2,
                borderColor: checked ? colors.primary : colors.gray400,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {checked ? (
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} />
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
