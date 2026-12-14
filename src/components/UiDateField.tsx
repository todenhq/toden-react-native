import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { radius, sizing, spacing } from '../config/theme';
import {
  addMonth,
  dayLabel,
  monthMatrix,
  monthYearLabel,
  parseIsoDate,
  toIsoDate,
  weekdayInitials,
  type CalendarDate,
} from '../lib/calendar';
import { useFlowLanguage } from '../i18n/useFlowLanguage';
import { useText } from '../i18n/useText';
import { Icon } from './Icon';
import { useTheme } from './runtime';
import { UiText } from './Typography';
import { FloatingSheet } from './glass/FloatingSheet';
import { useFieldControl } from './UiField';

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
  invalid = false,
  title,
  maxDate,
}: {
  value?: string;
  onChange: (iso: string) => void;
  placeholder?: string;
  error?: string | null;
  /** Draws the field in the error colour without a message under it. */
  invalid?: boolean;
  /** The sheet's title: the field's label (web's DateField `title`). */
  title?: string;
  /** The last day that can be picked (`YYYY-MM-DD`): later days are shown
   *  but cannot be chosen, and the calendar does not page past its month. */
  maxDate?: string;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const [open, setOpen] = useState(false);
  const selected = parseIsoDate(value);
  const shownPlaceholder = placeholder ?? t('general.date.placeholder');
  // Inside a UiField the field's box draws the edge and the states, and a tap
  // anywhere on it opens the calendar. The calendar glyph stays either way: it
  // says what the control is (the box carries no icon of its own, 2026-12-11).
  const field = useFieldControl();
  useEffect(() => {
    if (!field) return undefined;
    field.setActivate(() => setOpen(true));
    return () => field.setActivate(null);
  }, [field]);
  const spoken = selected ? t('general.date.selected', { value }) : shownPlaceholder;

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={field ? `${field.accessibilityLabel}, ${spoken}` : spoken}
        accessibilityHint={field?.accessibilityHint}
        style={
          field
            ? { flexDirection: 'row', alignItems: 'center', minHeight: sizing.inputHeight - 2 }
            : {
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.md,
                borderRadius: radius.sm,
                // Mirrors UiInput's border grammar so the two field kinds sit
                // side by side without looking like different systems.
                borderWidth: error || invalid ? 1.5 : 1,
                borderColor: error || invalid ? colors.error : colors.border,
                backgroundColor: colors.background,
              }
        }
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
          max={parseIsoDate(maxDate)}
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

/** Whether a (year, month0) comes after another. */
function monthAfter(a: { year: number; month0: number }, b: { year: number; month0: number }): boolean {
  return a.year > b.year || (a.year === b.year && a.month0 > b.month0);
}

function DatePickerSheet({
  title,
  initial,
  max,
  onClose,
  onPick,
}: {
  title: string;
  initial: ReturnType<typeof parseIsoDate>;
  max: CalendarDate | null;
  onClose: () => void;
  onPick: (iso: string) => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const { code: language } = useFlowLanguage();
  const today = new Date();
  const [cursor, setCursor] = useState(() => {
    const start = {
      year: initial?.year ?? today.getFullYear(),
      month0: initial?.month0 ?? today.getMonth(),
    };
    // A value past the last day opens on the last day's month.
    return max && monthAfter(start, max) ? { year: max.year, month0: max.month0 } : start;
  });
  const [pickingYear, setPickingYear] = useState(false);
  const lastYear = max ? Math.min(MAX_YEAR, max.year) : MAX_YEAR;
  const atLastMonth = !!max && !monthAfter(max, cursor);
  const isPastMax = (d: number) =>
    !!max && toIsoDate({ year: cursor.year, month0: cursor.month0, day: d }) > toIsoDate(max);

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
            disabled={atLastMonth}
            hitSlop={8}
            accessibilityLabel={t('general.date.nextMonth')}
            accessibilityState={{ disabled: atLastMonth }}
            style={{ padding: spacing.sm, opacity: atLastMonth ? 0.3 : 1 }}
          >
            <Icon name="chevron-right" size={20} color={colors.textSecondary} />
          </Pressable>
        </View>

        {/* The years scroll inside the sheet's own scroll view: Android
            scrolls a nested list only when nested scrolling is on. */}
        {pickingYear ? (
          <ScrollView style={{ height: 280 }} nestedScrollEnabled>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {Array.from({ length: lastYear - MIN_YEAR + 1 }, (_, i) => lastYear - i).map((y) => (
                <Pressable
                  key={y}
                  onPress={() => {
                    // The last year opens no later than the last day's month.
                    setCursor((c) =>
                      max && monthAfter({ year: y, month0: c.month0 }, max)
                        ? { year: y, month0: max.month0 }
                        : { ...c, year: y },
                    );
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
                      disabled={isPastMax(day)}
                      accessibilityRole="button"
                      accessibilityLabel={dayLabel(cursor.year, cursor.month0, day, language)}
                      accessibilityState={{ disabled: isPastMax(day) }}
                      style={{
                        opacity: isPastMax(day) ? 0.3 : 1,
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
