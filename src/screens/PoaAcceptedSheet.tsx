import React from 'react';
import { useWindowDimensions, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { Icon } from '../components/Icon';
import { SHEET_BODY_INSET, SheetCard, SheetInset, SheetRow } from '../components/SheetParts';
import { FloatingSheet } from '../components/glass/FloatingSheet';
import { SheetScrollView } from '../components/glass/sheetChrome';
import { useText } from '../i18n/useText';
import { acceptedSubtypes, poaKindDays, poaPeriodLabel, poaSubtypeKey } from '../lib/poa-subtypes';
import type { PoaDocumentType, ProofOfAddressConfig } from '../types/workflow';
import { POA_TYPE_ICONS } from './PoaAcceptedDocuments';

// ---------------------------------------------------------------------------
// Every document the workflow accepts, kind by kind, with how recent each kind
// must be. The SDK's own bottom sheet (FloatingSheet, as the key-person and
// country sheets use it): dragged down, the close button or the backdrop
// dismisses it. The kind picked on the step is highlighted. Mirrors the web
// SDK's steps/PoaAcceptedSheet.tsx.
// ---------------------------------------------------------------------------

export function PoaAcceptedSheet({
  open,
  kinds,
  selected,
  poa,
  labelFor,
  otherLabel,
  onClose,
}: {
  open: boolean;
  kinds: PoaDocumentType[];
  /** The kind picked on the step, marked in the list. */
  selected: PoaDocumentType;
  poa: ProofOfAddressConfig | undefined;
  labelFor: (kind: PoaDocumentType) => string;
  otherLabel: string | null;
  onClose: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const { height } = useWindowDimensions();

  return (
    <FloatingSheet
      visible={open}
      onClose={onClose}
      maxHeight={height * 0.85}
      closeLabel={t('proofOfAddress.accepted.close')}
      title={t('proofOfAddress.accepted.title')}
      description={t('proofOfAddress.accepted.description')}
      // Its scroll view is the body under the pinned bar; the title scrolls in it.
      scroll={false}
    >
      {/* One soft grouped card (the chip intro's language, 2026-12-02): each
          kind's glyph in a round tinted tile, its period as a chip and its
          documents ticked below; the kind picked on the step is tinted. The
          card runs to the sheet's edges over the body's padding (2026-12-11);
          the scroll view's content box is the full width, so nothing clips it. */}
      <SheetInset>
        <SheetScrollView bounces={false} contentContainerStyle={{ paddingHorizontal: SHEET_BODY_INSET, paddingBottom: spacing.lg }}>
          <SheetCard accessibilityRole="list">
            {kinds.map((kind, i) => {
              const documents =
                kind === 'other' && otherLabel
                  ? [otherLabel]
                  : acceptedSubtypes(kind, poa?.documentSubtypes).map((s) => t(poaSubtypeKey(s)));
              const period = poaPeriodLabel(poaKindDays(poa, kind), t);
              return (
                <SheetRow
                  key={kind}
                  first={i === 0}
                  icon={POA_TYPE_ICONS[kind]}
                  title={labelFor(kind)}
                  selected={kind === selected}
                  accessibilityLabel={t('proofOfAddress.accepted.rowLabel', { kind: labelFor(kind), period, documents: documents.join(', ') })}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      alignSelf: 'flex-start',
                      gap: 5,
                      marginTop: 6,
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      borderRadius: radius.full,
                      backgroundColor: `${colors.primary}1A`,
                    }}
                  >
                    <Icon name="calendar" size={12} color={colors.primary} />
                    <UiText
                      variant="bodySmall"
                      color={colors.primary}
                      style={{ fontSize: 12, lineHeight: 16, fontWeight: '600' }}
                    >
                      {period}
                    </UiText>
                  </View>
                  <View style={{ marginTop: 10, gap: 6 }}>
                    {documents.map((document) => (
                      <View key={document} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                        <View style={{ marginTop: 2 }}>
                          <Icon name="check" size={14} color={colors.primary} />
                        </View>
                        <UiText variant="bodySmall" color={colors.textDark} style={{ flex: 1 }}>
                          {document}
                        </UiText>
                      </View>
                    ))}
                  </View>
                </SheetRow>
              );
            })}
          </SheetCard>
        </SheetScrollView>
      </SheetInset>
    </FloatingSheet>
  );
}
