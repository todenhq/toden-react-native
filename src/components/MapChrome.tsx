import React from 'react';
import { Pressable, View } from 'react-native';

import { radius } from '../config/theme';
import { useTheme } from './runtime';
import { Icon } from './Icon';
import { UiText } from './Typography';
import { useText } from '../i18n/useText';

// The map's furniture, split from MapPinPicker per the 200-line rule.

/** Zoom controls, top end (top-right left to right). Absent on a read-only summary map. */
export function MapZoomControls({ onZoom }: { onZoom: (delta: number) => void }): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  return (
    <View
      style={{
        position: 'absolute',
        end: 8,
        top: 8,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.background,
        overflow: 'hidden',
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('address.map.zoomIn')}
        onPress={() => onZoom(1)}
        style={{ padding: 8 }}
      >
        <Icon name="plus" size={16} color={colors.textDark} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('address.map.zoomOut')}
        onPress={() => onZoom(-1)}
        style={{ padding: 8, borderTopWidth: 1, borderTopColor: colors.border }}
      >
        <Icon name="minus" size={16} color={colors.textDark} />
      </Pressable>
    </View>
  );
}

/**
 * OSM tile-usage terms require this to be visible wherever the tiles are. Kept
 * in English in every language: it is the licence's own attribution line.
 */
export function MapAttribution(): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        end: 6,
        bottom: 4,
        paddingHorizontal: 4,
        borderRadius: 3,
        backgroundColor: colors.background + 'B3',
      }}
    >
      <UiText variant="bodySmall" style={{ fontSize: 10 }} color={colors.textSecondary}>
        © OpenStreetMap contributors
      </UiText>
    </View>
  );
}
