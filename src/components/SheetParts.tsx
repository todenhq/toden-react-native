import React, { createContext, useContext } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme } from './runtime';
import { UiText, type UiTextProps } from './Typography';
import { Icon, type IconName } from './Icon';
import { SHEET_BODY, SHEET_BODY_INSET, sheetCardBox, sheetRowPadding } from './sheetBleed';
import { useSheetTitle } from './glass/sheetChrome';

export { SHEET_BODY, SHEET_BODY_INSET, sheetCardBox, sheetRowPadding };

// ---------------------------------------------------------------------------
// The pieces every bottom sheet is drawn from, in the chip intro's language
// (screens/nfc/NfcIntro.tsx, screens/BackgroundAskParts.tsx; user,
// 2026-12-02): an icon in two soft rings over a left-aligned title, one soft
// grouped card with a round tinted tile leading each row and a hairline
// between rows, and a tinted note for the one thing to know.
// ---------------------------------------------------------------------------

/** An icon in two soft rings: the opening of an explaining sheet. */
export function SheetHero({
  icon,
  tone = 'primary',
}: {
  icon: IconName;
  tone?: 'primary' | 'error';
}): React.ReactElement {
  const { colors } = useTheme();
  const tint = tone === 'error' ? colors.error : colors.primary;
  return (
    <View
      style={{
        width: 76,
        height: 76,
        borderRadius: radius.full,
        backgroundColor: `${tint}14`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: radius.full,
          backgroundColor: `${tint}2E`,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={icon} size={26} color={tint} />
      </View>
    </View>
  );
}

/** A sheet's opening: the hero, then its title and one line of why, left-aligned. */
export function SheetIntro({
  icon,
  title,
  description,
  tone,
}: {
  icon: IconName;
  title: string;
  description?: string;
  tone?: 'primary' | 'error';
}): React.ReactElement {
  const { colors } = useTheme();
  // Tells the sheet's pinned bar where the title ends (glass/sheetChrome.tsx).
  const titleMeasure = useSheetTitle(title);
  return (
    <View>
      <SheetHero icon={icon} tone={tone} />
      <UiText variant="heading2" color={colors.textDark} accessibilityRole="header" style={{ marginTop: spacing.md }} {...titleMeasure}>
        {title}
      </UiText>
      {description ? (
        <UiText variant="bodyMedium" color={colors.textSecondary} style={{ marginTop: spacing.xs }}>
          {description}
        </UiText>
      ) : null}
    </View>
  );
}

/**
 * A sheet's large title written by the sheet itself (not SheetIntro): the
 * heading, which tells the pinned bar where it ends so its compact copy shows
 * once it has scrolled under the bar (glass/sheetChrome.tsx).
 */
export function SheetTitle({ title, ...props }: Omit<UiTextProps, 'children'> & { title: string }): React.ReactElement {
  const measure = useSheetTitle(title);
  return (
    <UiText variant="heading2" {...props} {...measure}>
      {title}
    </UiText>
  );
}

/** The side padding of the sheet body around this point, 0 outside a sheet. */
const SheetBodyInsetContext = createContext(0);

/**
 * The side padding of the sheet body a grouped card sits in, 0 outside a
 * sheet: what the card reaches back over and what its rows pad by
 * (sheetBleed.ts).
 */
export function useSheetInset(): number {
  return useContext(SheetBodyInsetContext);
}

/**
 * Tells the grouped cards below that they sit in a sheet body padded by
 * `inset` at the sides, for a body that pads itself (a scroll view's
 * content). Every other sheet body is a SheetBody.
 */
export function SheetInset({
  inset = SHEET_BODY_INSET,
  children,
}: {
  inset?: number;
  children: React.ReactNode;
}): React.ReactElement {
  return <SheetBodyInsetContext.Provider value={inset}>{children}</SheetBodyInsetContext.Provider>;
}

/** A sheet's body: the house padding, told to the grouped cards inside it so they run to the sheet's edges. */
export function SheetBody({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <SheetInset inset={SHEET_BODY.paddingHorizontal}>
      <View style={[SHEET_BODY, style]}>{children}</View>
    </SheetInset>
  );
}

/**
 * The soft grouped card the rows sit in. In a sheet body it runs to the
 * sheet's left and right edges with square sides; elsewhere it keeps the
 * workflow's corner.
 */
export function SheetCard({
  children,
  accessibilityRole,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  accessibilityRole?: 'radiogroup' | 'list';
  accessibilityLabel?: string;
}): React.ReactElement {
  const { colors } = useTheme();
  const inset = useSheetInset();
  return (
    <View
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      style={{ ...sheetCardBox(inset), backgroundColor: colors.surfaceSoft, overflow: 'hidden' }}
    >
      {children}
    </View>
  );
}

/** The round tinted tile leading a row. */
export function SheetTile({
  icon,
  tone = 'primary',
}: {
  icon: IconName;
  tone?: 'primary' | 'success';
}): React.ReactElement {
  const { colors } = useTheme();
  const tint = tone === 'success' ? colors.success : colors.primary;
  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: radius.full,
        backgroundColor: `${tint}24`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={icon} size={20} color={tint} />
    </View>
  );
}

/** A radio at a row's end. */
export function SheetRadio({ on }: { on: boolean }): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: 22,
        height: 22,
        borderRadius: 11,
        borderWidth: 2,
        borderColor: on ? colors.primary : colors.gray400,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} /> : null}
    </View>
  );
}

/**
 * One row of a SheetCard: a leading tile (or any leading view), a title and a
 * caption, and an optional end (a radio, a check). Pressable when it has an
 * `onPress`; the chosen row is lightly tinted.
 */
export function SheetRow({
  icon,
  leading,
  title,
  titleLines,
  caption,
  first,
  selected = false,
  trailing,
  onPress,
  accessibilityRole = 'button',
  accessibilityLabel,
  children,
}: {
  icon?: IconName;
  /** Instead of the icon tile: a flag, a photo. */
  leading?: React.ReactNode;
  title: string;
  /** At most this many lines of title (an address), else as many as it needs. */
  titleLines?: number;
  caption?: string | null;
  /** The card's top row: no rule above it. */
  first: boolean;
  selected?: boolean;
  trailing?: React.ReactNode;
  onPress?: () => void;
  accessibilityRole?: 'button' | 'radio';
  accessibilityLabel?: string;
  /** Anything under the caption (a list of documents). */
  children?: React.ReactNode;
}): React.ReactElement {
  const { colors } = useTheme();
  const inset = useSheetInset();
  const label = accessibilityLabel ?? [title, caption].filter(Boolean).join(', ');
  const body = (pressed: boolean): React.ReactElement => (
    <View
      style={{
        flexDirection: 'row',
        alignItems: children ? 'flex-start' : 'center',
        gap: spacing.md,
        ...sheetRowPadding(inset),
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: colors.border,
        backgroundColor: selected || pressed ? `${colors.primary}14` : 'transparent',
      }}
    >
      {leading ?? (icon ? <SheetTile icon={icon} /> : null)}
      <View style={{ flex: 1, minWidth: 0, paddingTop: children ? 2 : 0 }}>
        <UiText variant="heading3" color={colors.textDark} numberOfLines={titleLines}>
          {title}
        </UiText>
        {caption ? (
          <UiText variant="bodySmall" color={colors.textSecondary} style={{ marginTop: 2 }}>
            {caption}
          </UiText>
        ) : null}
        {children}
      </View>
      {trailing}
    </View>
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label}>
        {body(false)}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={accessibilityRole}
      accessibilityState={accessibilityRole === 'radio' ? { checked: selected } : undefined}
      accessibilityLabel={label}
    >
      {({ pressed }) => body(pressed)}
    </Pressable>
  );
}

/** The one thing to know, in a tinted card: a round tile and a line. */
export function SheetNote({
  icon,
  text,
  tone = 'primary',
}: {
  icon: IconName;
  text: string;
  tone?: 'primary' | 'warning';
}): React.ReactElement {
  const { colors } = useTheme();
  const tint = tone === 'warning' ? colors.warning : colors.primary;
  return (
    <View
      accessible
      accessibilityLabel={text}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radius.lg,
        backgroundColor: `${tint}1A`,
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: radius.full,
          backgroundColor: `${tint}2E`,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={icon} size={20} color={tint} />
      </View>
      <UiText variant="bodyMedium" color={colors.textDark} style={{ flex: 1 }}>
        {text}
      </UiText>
    </View>
  );
}
