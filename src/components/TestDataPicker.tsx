import React, { useRef, useState } from 'react';
import { Platform, Pressable, useWindowDimensions, View } from 'react-native';

import { spacing } from '../config/theme';
import type { TestIdTone } from '../lib/testIds';
import { FloatingSheet } from './glass/FloatingSheet';
import { SheetScrollView } from './glass/sheetChrome';
import { Icon } from './Icon';
import type { IconName } from './icons/names';
import { useTheme } from './runtime';
import { SheetBody, SheetCard, SheetIntro, SheetRow } from './SheetParts';
import { useTestResultTint } from './TestResultSheet';
import { UiText } from './Typography';

// ---------------------------------------------------------------------------
// The tester's "Test data" control at the end of a field's label row, and its
// sheet: the house floating sheet with the flask in its rings, a title and its
// line, then one row per outcome with its tint, its label and the value.
// Picking a row fills the field, closes the sheet and puts focus back in the
// field; nothing is submitted or sent. Shared by the ID number field
// (TestIdsPicker) and the phone and email fields (TestContactsPicker). The
// same as the web and Flutter SDKs.
// ---------------------------------------------------------------------------

/** Each tone's icon, and the test result tint it shares: an icon and a word, never colour alone. */
const TONES: Record<TestIdTone, { icon: IconName; tint: 'approved' | 'review' | 'declined' }> = {
  success: { icon: 'circle-check', tint: 'approved' },
  warning: { icon: 'alert', tint: 'review' },
  danger: { icon: 'circle-x', tint: 'declined' },
};

const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

/** The time the sheet takes to slide away on Android, where no dismissal is reported. */
const SHEET_CLOSE_MS = 320;

/** One row of the sheet, already in the flow's language. */
export interface TestDataRow {
  /** Unique within the list. */
  key: string;
  tone: TestIdTone;
  /** The outcome's label. */
  label: string;
  /** The value as shown: a number, an address. */
  value: string;
  /** What a screen reader says for the row: "{label}, {value}". */
  spoken: string;
}

/**
 * Where a row shows its value: at the end in tabular monospace (a number), or
 * under the label as its caption (an address, too long for the end).
 */
export type TestDataValuePlacement = 'trailing' | 'caption';

/** What the sheet shows: its title and line, the rows, and the one in the field. */
export interface TestDataSheetContent {
  title: string;
  body: string;
  rows: readonly TestDataRow[];
  /** The row the field holds now: it shows selected. */
  selectedKey: string | null;
  valuePlacement?: TestDataValuePlacement;
}

export function TestDataControl({
  controlLabel,
  current,
  testID,
  sheet,
  onPick,
  focusField,
}: {
  /** "Test data". */
  controlLabel: string;
  /** The outcome the field holds now, if any: its label is spoken and its icon follows. */
  current: { label: string; tone: TestIdTone } | null;
  testID: string;
  sheet: TestDataSheetContent;
  /** Fills the field from the picked row, then closes the sheet and asks for focus back. */
  onPick: (key: string, actions: { close: () => void; refocus: () => void }) => void;
  /** Moves focus back to the field. */
  focusField: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  // Focus waits for the sheet to be gone: iOS reports it, Android does not.
  const focusPending = useRef(false);
  const refocus = () => {
    if (Platform.OS === 'ios') focusPending.current = true;
    else setTimeout(focusField, SHEET_CLOSE_MS);
  };
  const onDismiss = () => {
    if (!focusPending.current) return;
    focusPending.current = false;
    focusField();
  };
  const { height: screenHeight } = useWindowDimensions();
  // The flask and Test data as ever; with a test value in the field, the
  // picked outcome's icon follows them in its tint, as on the sheet's row
  // (user, 2026-12-12). The outcome is spoken with the control's name.
  const toneTint = useTestResultTint(current ? TONES[current.tone].tint : undefined);
  const ink = colors.primary;
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={current ? `${controlLabel}, ${current.label}` : controlLabel}
        testID={testID}
        // A 32pt pill inside a 44pt touch target, pulled in by 8pt top and
        // bottom so the label row keeps its height and the gap to the field is
        // as it was (user, 2026-12-12); the slop gives the touch back.
        hitSlop={{ top: 14, bottom: 14, left: 6, right: 6 }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.xs + 2,
          minHeight: 32,
          marginVertical: -8,
          paddingHorizontal: spacing.sm + 2,
          borderRadius: 999,
          backgroundColor: pressed ? `${colors.primary}1A` : 'transparent',
        })}
      >
        <Icon name="flask" size={14} color={ink} />
        <UiText variant="bodySmall" color={ink} style={{ fontWeight: '600' }}>
          {controlLabel}
        </UiText>
        {current ? <Icon name={TONES[current.tone].icon} size={14} color={toneTint} /> : null}
      </Pressable>
      {/* Capped, and the body scrolls: the list is longer than a phone's
          screen (user, 2026-12-12), and the sheet does not scroll for it. */}
      <FloatingSheet visible={open} onClose={() => setOpen(false)} onDismiss={onDismiss} maxHeight={screenHeight * 0.85} scroll={false}>
        <SheetScrollView showsVerticalScrollIndicator={false}>
          <TestDataSheetBody {...sheet} onPick={(key) => onPick(key, { close: () => setOpen(false), refocus })} />
        </SheetScrollView>
      </FloatingSheet>
    </>
  );
}

/** The sheet's content: its opening and one radio row per outcome. */
export function TestDataSheetBody({
  title,
  body,
  rows,
  selectedKey,
  valuePlacement = 'trailing',
  onPick,
}: TestDataSheetContent & { onPick: (key: string) => void }): React.ReactElement {
  const { colors } = useTheme();
  return (
    <SheetBody>
      <View style={{ marginBottom: spacing.lg }}>
        <SheetIntro icon="flask" title={title} description={body} />
      </View>
      {/* One choice among them, the one in the field selected (user, 2026-12-12). */}
      <SheetCard accessibilityRole="radiogroup" accessibilityLabel={title}>
        {rows.map((row, i) => {
          const selected = row.key === selectedKey;
          const captioned = valuePlacement === 'caption';
          return (
            <SheetRow
              accessibilityRole="radio"
              selected={selected}
              key={row.key}
              first={i === 0}
              leading={<ToneTile tone={row.tone} />}
              title={row.label}
              caption={captioned ? row.value : null}
              accessibilityLabel={row.spoken}
              trailing={
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  {captioned ? null : (
                    <UiText
                      variant="bodySmall"
                      color={selected ? colors.textDark : colors.textSecondary}
                      style={{ fontFamily: MONO, fontVariant: ['tabular-nums'] }}
                    >
                      {row.value}
                    </UiText>
                  )}
                  <View style={{ width: 16, opacity: selected ? 1 : 0 }}>
                    <Icon name="check" size={16} color={colors.primary} />
                  </View>
                </View>
              }
              onPress={() => onPick(row.key)}
            />
          );
        })}
      </SheetCard>
    </SheetBody>
  );
}

/** A row's round tile: its tone's icon in the house tint. */
function ToneTile({ tone }: { tone: TestIdTone }): React.ReactElement {
  const { icon, tint } = TONES[tone];
  const colour = useTestResultTint(tint);
  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: `${colour}24`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={icon} size={20} color={colour} />
    </View>
  );
}
