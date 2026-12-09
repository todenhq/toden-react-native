import React, { memo, useEffect, useMemo, useState } from 'react';
import { FlatList, Keyboard, Platform, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme, useVerificationStore } from './runtime';
import { GlassIconButton } from './GlassIconButton';
import { UiText } from './Typography';
import { Icon } from './Icon';
import { useInputFontFamily } from './fonts';
import { FloatingSheet } from './glass/FloatingSheet';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '../i18n/languages.g';
import { filterLanguages } from './languageFilter';
import { useFlowLanguage } from '../i18n/useFlowLanguage';
import { useText } from '../i18n/useText';

// ---------------------------------------------------------------------------
// The language picker in the flow's header, on every screen, shown when the
// workflow (or the app) sets `languageSelector`. A globe and the current
// language's code ("EN"); it opens a searchable sheet of every language. A pick
// becomes the flow's `language`, so every screen, the store's own messages
// and the layout direction follow it at once, and its pack downloads
// (i18n/language-pack.ts).
// ---------------------------------------------------------------------------


const ENGLISH: SupportedLanguage = { code: 'en', english: 'English', native: 'English', rtl: false };

/** How the header names a language: its code in capitals ("EN", "PT-BR"). */
export function languageBadge(code: string): string {
  return code.toUpperCase();
}

/**
 * The language control in the flow's header, on every screen: the current
 * language's code, opening the sheet of every language. Shown when the
 * workflow (or the app) sets `languageSelector`. `plain` when it shares the
 * header's glass capsule with the other controls (components/GlassIconButton).
 */
export function LanguageHeaderButton({ plain = false }: { plain?: boolean }): React.ReactElement {
  const store = useVerificationStore();
  const t = useText();
  const { code } = useFlowLanguage();
  const [open, setOpen] = useState(false);
  const current: SupportedLanguage = SUPPORTED_LANGUAGES.find((l) => l.code === code) ?? ENGLISH;
  const pick = (next: string): void => {
    setOpen(false);
    if (next !== code) store.setState({ config: { ...store.getState().config, language: next } });
  };
  return (
    <>
      <GlassIconButton
        icon="globe"
        label={languageBadge(current.code)}
        onPress={() => setOpen(true)}
        plain={plain}
        accessibilityLabel={t('welcome.language.change', { language: current.native })}
      />
      <LanguageSheet visible={open} selected={current.code} onPick={pick} onClose={() => setOpen(false)} />
    </>
  );
}

function LanguageSheet({
  visible,
  selected,
  onPick,
  onClose,
}: {
  visible: boolean;
  selected: string;
  onPick: (code: string) => void;
  onClose: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const fontFamily = useInputFontFamily();
  const { height: screenHeight } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const [keyboard, setKeyboard] = useState(0);

  useEffect(() => {
    const show = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hide = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const shown = Keyboard.addListener(show, (e) => setKeyboard(e.endCoordinates.height));
    const hidden = Keyboard.addListener(hide, () => setKeyboard(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  const maxHeight = Math.min(Math.max((screenHeight - keyboard) * 0.85, 240), screenHeight * 0.6);
  const rows = useMemo(() => filterLanguages(SUPPORTED_LANGUAGES, query), [query]);
  const close = (): void => {
    setQuery('');
    onClose();
  };

  return (
    <FloatingSheet
      visible={visible}
      onClose={close}
      maxHeight={maxHeight}
      bottomOffset={keyboard}
      closeLabel={t('welcome.language.close')}
      title={t('welcome.language.title')}
      classicHeader
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          height: 44,
          paddingHorizontal: 12,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.border,
        }}
      >
        <Icon name="search" size={16} color={colors.textSecondary} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('welcome.language.search')}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={t('welcome.language.search')}
          autoCorrect={false}
          selectionColor={colors.primary}
          style={{ flex: 1, height: '100%', padding: 0, color: colors.textDark, fontSize: 16, fontFamily }}
        />
      </View>
      <FlatList
        data={rows}
        keyExtractor={(l) => l.code}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 6, paddingBottom: spacing.lg }}
        ListEmptyComponent={
          <UiText variant="bodyMedium" style={{ padding: spacing.lg, textAlign: 'center' }}>
            {t('welcome.language.noMatch')}
          </UiText>
        }
        renderItem={({ item }) => (
          <LanguageRow
            language={item}
            isSelected={item.code === selected}
            onPress={() => {
              setQuery('');
              onPick(item.code);
            }}
          />
        )}
      />
    </FloatingSheet>
  );
}

const LanguageRow = memo(function LanguageRow({
  language,
  isSelected,
  onPress,
}: {
  language: SupportedLanguage;
  isSelected: boolean;
  onPress: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const listRtl = useFlowLanguage().rtl;
  // The English name is a second line only where it says something new.
  const secondary = language.english !== language.native ? language.english : null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: isSelected }}
      accessibilityLabel={secondary ? `${language.native}, ${secondary}` : language.native}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 56,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: radius.xs,
        backgroundColor: isSelected || pressed ? colors.backgroundSecondary : 'transparent',
      })}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        {/* Each name is set in its own direction, so Arabic reads right to
            left in an English list and Latin names left to right in an
            Arabic one. */}
        <UiText
          variant="body"
          numberOfLines={1}
          style={{
            fontWeight: isSelected ? '500' : '400',
            writingDirection: language.rtl ? 'rtl' : 'ltr',
            // Aligned to the list, not to the name's own direction, so the
            // Arabic row lines up with the others.
            textAlign: listRtl ? 'right' : 'left',
          }}
        >
          {language.native}
        </UiText>
        {secondary ? (
          <UiText variant="bodySmall" color={colors.textSecondary} numberOfLines={1}>
            {secondary}
          </UiText>
        ) : null}
      </View>
      {isSelected ? <Icon name="check" size={18} color={colors.primary} /> : null}
    </Pressable>
  );
});
