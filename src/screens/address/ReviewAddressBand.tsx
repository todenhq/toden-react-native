import React from 'react';
import { Pressable, View } from 'react-native';

import { radius, spacing } from '../../config/theme';
import { useTheme } from '../../components/runtime';
import { UiText } from '../../components/Typography';
import { useText } from '../../i18n/useText';
import { Icon } from '../../components/Icon';
import { LineSkeleton } from '../../components/LineSkeleton';

// The address band under the review card's map (200-line split from
// AddressReviewStep): the success card's header-band language, so the
// confirmation and the "check active" card read as one design. Web's exact
// geometry: the band's row clears the thumbnails with pr-32 (128) and
// min-h-[4.25rem] (68). Flutter draws the same band. EXACTLY 128: the 12 of
// breathing room once added here starved the "Pinned address" pill on a
// 360dp phone (the S24, 2026-09-08), so the label wrapped inside its pill
// here and overflowed on Flutter.
//
// The 128 also put Edit flush against the entrance photo's edge (the photo is
// 112 wide, 16 from the card's edge), so when something hangs over the band
// Edit moves under the address, clear of the photo, and the pill gets the
// width Edit used to take.

const BAND_CLEARANCE = 128;
const BAND_MIN_HEIGHT = 68;

export function ReviewAddressBand({
  isBusiness,
  hasAddress,
  line,
  labelling,
  directions,
  clearsHero,
  onEdit,
}: {
  isBusiness: boolean;
  hasAddress: boolean;
  /** The composed line; '' while the pin has no readable address yet. */
  line: string;
  labelling: boolean;
  directions: string | null;
  /** Something hangs over the map's edge: the band clears it. */
  clearsHero: boolean;
  onEdit: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const editLink = (
    <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={t('address.review.edit')} hitSlop={8}>
      <UiText variant="bodyMedium" color={colors.primary}>
        {t('address.review.edit')}
      </UiText>
    </Pressable>
  );
  return (
        <View
          style={{
            backgroundColor: `${colors.primary}0F`,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.md,
            paddingRight: clearsHero ? BAND_CLEARANCE : spacing.md,
            minHeight: clearsHero ? BAND_MIN_HEIGHT : undefined,
            borderBottomLeftRadius: radius.md - 1,
            borderBottomRightRadius: radius.md - 1,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  alignSelf: 'flex-start',
                  gap: spacing.sm,
                  maxWidth: '100%',
                  paddingHorizontal: spacing.sm + 2,
                  paddingVertical: 4,
                  borderRadius: radius.full,
                  backgroundColor: `${colors.primary}1A`,
                }}
              >
                <Icon name="map-pin" size={12} color={colors.primary} />
                {/* One line, shrinking with an ellipsis when starved (a large
                    text scale), as Flutter's pill does. */}
                <UiText
                  variant="bodySmall"
                  color={colors.primary}
                  numberOfLines={1}
                  style={{ flexShrink: 1, fontSize: 11, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' }}
                >
                  {t(isBusiness ? 'address.review.badge.business' : 'address.review.badge')}
                </UiText>
              </View>

              {/* Never coordinates: an unread pin shows a skeleton line while
                  its address is still coming. Web's `text-base font-semibold`:
                  the body face, not a heading. */}
              {hasAddress && !line && labelling ? (
                <LineSkeleton label={t('address.line.pending')} variant="body" barHeight={12} width="70%" style={{ marginTop: spacing.xs }} />
              ) : (
                <UiText variant="body" style={{ marginTop: spacing.xs, fontWeight: '600' }}>
                  {!hasAddress ? t('address.review.noPin') : line || t('address.line.unavailable')}
                </UiText>
              )}

              {directions ? (
                <UiText variant="bodySmall" color={colors.textSecondary} style={{ marginTop: 2 }}>
                  {t('address.review.directionsQuoted', { directions })}
                </UiText>
              ) : null}

              {clearsHero ? <View style={{ alignSelf: 'flex-start', marginTop: spacing.sm }}>{editLink}</View> : null}
            </View>

            {/* A plain link (web `text-sm text-primary`), beside the address
                only when nothing hangs over the band. */}
            {clearsHero ? null : editLink}
          </View>
        </View>
  );
}
