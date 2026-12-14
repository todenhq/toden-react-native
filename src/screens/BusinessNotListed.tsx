import React from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '../components/Icon';
import { SheetCard, SheetRow } from '../components/SheetParts';
import { UiText } from '../components/Typography';
import { useTheme } from '../components/runtime';
import { useText } from '../i18n/useText';

// ---------------------------------------------------------------------------
// The way to a company the search does not have, and the way back.
//
// Under the search, a card in the chip intro's language (components/
// SheetParts.tsx): a round tinted tile, "Not in the registry?" and a softer
// "Enter the details yourself.", and a chevron. It used to be a faint text
// link people missed. It opens the full details form straight away; on that
// form a small link leads back to the search. Mirrors the web SDK's
// components/BusinessNotListed.tsx and Flutter's business_not_listed.dart.
// ---------------------------------------------------------------------------

/** The "Not in the registry?" card under the search: one button. */
export function BusinessNotListedCard({ onPress }: { onPress: () => void }): React.ReactElement {
  const t = useText();
  const { colors } = useTheme();
  const title = t('business.search.notListedTitle');
  const body = t('business.search.notListedBody');
  return (
    <View style={{ marginTop: 12 }}>
      <SheetCard>
        <SheetRow
          first
          icon="pen-line"
          title={title}
          caption={body}
          accessibilityLabel={`${title} ${body}`}
          trailing={<Icon name="chevron-right" size={18} color={colors.textMuted} />}
          onPress={onPress}
        />
      </SheetCard>
    </View>
  );
}

/** On the typed-in form: back to the search, in the search box's own words. */
export function BusinessSearchInsteadLink({ onPress }: { onPress: () => void }): React.ReactElement {
  const t = useText();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={8}
      style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6, alignSelf: 'flex-start', marginBottom: 16 }}
    >
      {/* The icon stays beside the first line when the label wraps. */}
      <View style={{ marginTop: 2 }}>
        <Icon name="search" size={14} color={colors.textSecondary} />
      </View>
      <UiText variant="bodyMedium" color={colors.textSecondary} style={{ fontWeight: '500', flexShrink: 1 }}>
        {t('business.search.placeholder')}
      </UiText>
    </Pressable>
  );
}
