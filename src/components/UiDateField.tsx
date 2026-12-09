import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { addMonth, dayLabel, monthMatrix, monthYearLabel, parseIsoDate, toIsoDate, weekdayInitials } from '../lib/calendar';
import { useFlowLanguage } from '../i18n/useFlowLanguage';
import { useText } from '../i18n/useText';
import { Icon } from './Icon';
import { useTheme } from './runtime';
import { UiText } from './Typography';
import { FloatingSheet } from './glass/FloatingSheet';

/**
 * A date field that opens a REAL calendar picker, replacing the "type
 * YYYY-MM-DD" text input — nobody should hand-format an ISO date on a phone
 * keyboard. JS-drawn rather than `@react-native-community/datetimepicker`
 * because a native module would be a new install step for every SDK consumer,
 * and a JS calendar themes correctly (org palette, dark mode) for free — the
 * same reason the Flutter SDK wraps `showDatePicker` in its own theme.
 *
 * The value contract is unchanged: emits strict `YYYY-MM-DD`, exactly what the
 * text input produced and what the server validates.
 *
 * Years run NEWEST-FIRST in the year grid: the common date questions are
 * birthdays and document dates, both reached faster from the recent end.
 */
export function UiDateField({
  value,
  onChange,
  placeholder,
  error,
  title,
}: {
  value?: string;
  onChange: (iso: string) => void;
  placeholder?: string;
  error?: string | null;
  /** The sheet's title: the field's label (web's DateField `title`). */
  title?: string;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const [open, setOpen] = useState(false);
  const selected = parseIsoDate(value);
  const shownPlaceholder = placeholder ?? t('general.date.placeholder');

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={selected ? t('general.date.selected', { value }) : shownPlaceholder}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.md,
          borderRadius: radius.sm,
          // Mirrors UiInput's border grammar so the two field kinds sit
          // side by side without looking like different systems.
          borderWidth: error ? 1.5 : 1,
          borderColor: error ? colors.error : colors.border,
          backgroundColor: colors.background,
        }}
      >
        <Icon name="calendar" size={18} color={colors.textSecondary} />
        <View style={{ width: spacing.sm }} />
        <UiText variant="body" color={selected ? undefined : colors.textMuted} style={{ flex: 1 }}>
          {selected ? value! : shownPlaceholder}
        </UiText>
        <Icon name="chevron-down" size={18} color={colors.textSecondary} />
      </Pressable>
      {error ? (
        <UiText variant="bodySmall" color={colors.error} style={{ marginTop: spacing.xs }}>
          {error}
        </UiText>
      ) : null}

      {open ? (
        <DatePickerSheet
          title={title ?? placeholder ?? t('general.date.title')}
          initial={selected}
          onClose={() => setOpen(false)}
          onPick={(iso) => {
            setOpen(false);
            onChange(iso);
          }}
        />
      ) : null}
    </>
  );
}

/** Same range as the Flutter SDK's picker: 1900 through five years out. */
const MIN_YEAR = 1900;
const MAX_YEAR = new Date().getFullYear() + 5;

function DatePickerSheet({
  title,
  initial,
  onClose,
  onPick,
}: {
  title: string;
  initial: ReturnType<typeof parseIsoDate>;
  onClose: () => void;
  onPick: (iso: string) => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const { code: language } = useFlowLanguage();
  const today = new Date();
  const [cursor, setCursor] = useState({
    year: initial?.year ?? today.getFullYear(),
    month0: initial?.month0 ?? today.getMonth(),
  });
  const [pickingYear, setPickingYear] = useState(false);

  const weeks = monthMatrix(cursor.year, cursor.month0);
  const isToday = (d: number) =>
    cursor.year === today.getFullYear() && cursor.month0 === today.getMonth() && d === today.getDate();
  const isSelected = (d: number) =>
    !!initial && initial.year === cursor.year && initial.month0 === cursor.month0 && initial.day === d;

  return (
    <FloatingSheet visible onClose={onClose} closeLabel={t('general.date.close')} title={title}>
      {/* The calendar on the chip intro's soft card (2026-12-02). */}
      <View
        style={{
          marginHorizontal: spacing.lg,
          marginBottom: spacing.lg,
          padding: spacing.sm + 4,
          borderRadius: radius.lg,
          backgroundColor: colors.surfaceSoft,
        }}
      >
        {/* Month header: step, or tap the title to jump years. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm }}>
          <Pressable
            onPress={() => setCursor((c) => addMonth(c.year, c.month0, -1))}
            hitSlop={8}
            accessibilityLabel={t('general.date.previousMonth')}
            style={{ padding: spacing.sm }}
          >
            <Icon name="chevron-left" size={20} color={colors.textSecondary} />
          </Pressable>
          <Pressable
            onPress={() => setPickingYear((v) => !v)}
            accessibilityLabel={t('general.date.chooseYear')}
            style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4 }}
          >
            <UiText variant="label">{monthYearLabel(cursor.year, cursor.month0, language)}</UiText>
            <Icon name="chevron-down" size={16} color={colors.textSecondary} />
          </Pressable>
          <Pressable
            onPress={() => setCursor((c) => addMonth(c.year, c.month0, 1))}
            hitSlop={8}
            accessibilityLabel={t('general.date.nextMonth')}
            style={{ padding: spacing.sm }}
          >
            <Icon name="chevron-right" size={20} color={colors.textSecondary} />
          </Pressable>
        </View>

        {pickingYear ? (
          <ScrollView style={{ height: 280 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {Array.from({ length: MAX_YEAR - MIN_YEAR + 1 }, (_, i) => MAX_YEAR - i).map((y) => (
                <Pressable
                  key={y}
                  onPress={() => {
                    setCursor((c) => ({ ...c, year: y }));
                    setPickingYear(false);
                  }}
                  style={{ width: '25%', paddingVertical: spacing.sm, alignItems: 'center' }}
                >
                  <UiText
                    variant="body"
                    color={y === cursor.year ? colors.primary : undefined}
                    style={y === cursor.year ? { fontWeight: '600' } : undefined}
                  >
                    {String(y)}
                  </UiText>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        ) : (
          <>
            <View style={{ flexDirection: 'row' }}>
              {weekdayInitials(language).map((w, i) => (
                <UiText
                  key={`${w}${i}`}
                  variant="bodySmall"
                  color={colors.textMuted}
                  style={{ flex: 1, textAlign: 'center' }}
                >
                  {w}
                </UiText>
              ))}
            </View>
            {weeks.map((week, wi) => (
              <View key={wi} style={{ flexDirection: 'row' }}>
                {week.map((day, di) =>
                  day == null ? (
                    <View key={di} style={{ flex: 1, aspectRatio: 1 }} />
                  ) : (
                    <Pressable
                      key={di}
                      onPress={() => onPick(toIsoDate({ year: cursor.year, month0: cursor.month0, day }))}
                      accessibilityRole="button"
                      accessibilityLabel={dayLabel(cursor.year, cursor.month0, day, language)}
                      style={{
                        flex: 1,
                        aspectRatio: 1,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: radius.full,
                        backgroundColor: isSelected(day) ? colors.primary : undefined,
                        borderWidth: isToday(day) && !isSelected(day) ? 1 : 0,
                        borderColor: colors.primary,
                      }}
                    >
                      <UiText variant="body" color={isSelected(day) ? colors.onPrimary : undefined}>
                        {String(day)}
                      </UiText>
                    </Pressable>
                  ),
                )}
              </View>
            ))}
          </>
        )}
      </View>
    </FloatingSheet>
  );
}
