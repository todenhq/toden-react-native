import React from 'react';
import { View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { Icon } from '../components/Icon';
import { useText } from '../i18n/useText';

// ---------------------------------------------------------------------------
// The pieces of a supporting-document card.
//
// Split out of the card itself only for the file-length rule; they are that
// card's own furniture and nothing else builds them. The Flutter SDK splits
// the same three into supporting_document_parts.dart, for the same reason.
// ---------------------------------------------------------------------------

const MARKER = 40;

/** The chip intro's round tinted tile (2026-12-02): a document glyph, its
 *  place on a small badge when there are several, and a green check once it
 *  is provided, so the state reads without the number. */
export function DocumentMarker({
  done,
  position,
  total,
}: {
  done: boolean;
  position: number;
  total: number;
}): React.ReactElement {
  const { colors } = useTheme();
  const tint = done ? colors.success : colors.primary;
  return (
    <View
      style={{
        width: MARKER,
        height: MARKER,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: `${tint}24`,
      }}
    >
      <Icon name={done ? 'badge-check' : 'file-text'} size={20} color={tint} />
      {!done && total > 1 ? (
        <View
          style={{
            position: 'absolute',
            right: -5,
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
            {String(position)}
          </UiText>
        </View>
      ) : null}
    </View>
  );
}

/** Required or optional, in a word as well as a colour. */
export function DocumentStatePill({ required }: { required: boolean }): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  return (
    <View
      style={{
        paddingHorizontal: spacing.sm,
        paddingVertical: 2,
        borderRadius: radius.full,
        backgroundColor: required ? colors.errorBg : colors.background,
      }}
    >
      <UiText variant="bodySmall" color={required ? colors.error : colors.textSecondary} style={{ fontWeight: '600' }}>
        {t(required ? 'supportingDocuments.card.required' : 'supportingDocuments.card.optional')}
      </UiText>
    </View>
  );
}

/** What the server will take off this document, named as the author named it. */
export function DocumentReads({ reads }: { reads: readonly string[] }): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  return (
    <View
      style={{
        padding: spacing.sm + 4,
        borderRadius: radius.md,
        backgroundColor: colors.background,
      }}
    >
      {/* Sentence case, as the chip intro's labels (2026-12-02). */}
      <UiText variant="bodySmall" color={colors.textSecondary} style={{ fontWeight: '600' }}>
        {t('supportingDocuments.card.reads')}
      </UiText>
      <View
        style={{
          marginTop: spacing.sm,
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: spacing.xs + 2,
        }}
      >
        {reads.map((read) => (
          <View
            key={read}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: spacing.sm + 2,
              paddingVertical: 4,
              borderRadius: radius.full,
              backgroundColor: `${colors.primary}1A`,
            }}
          >
            <Icon name="check" size={12} color={colors.primary} />
            <View style={{ width: 4 }} />
            <UiText variant="bodySmall" color={colors.textDark} style={{ fontWeight: '500' }}>
              {read}
            </UiText>
          </View>
        ))}
      </View>
    </View>
  );
}
