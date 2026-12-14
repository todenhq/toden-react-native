import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, View } from 'react-native';

import { radius, sizing } from '../config/theme';
import { errorShownAtStart, fieldAccessibilityLabel, fieldLine, spokenFieldName } from '../config/fieldState';
import { useText } from '../i18n/useText';
import { Icon } from './Icon';
import { useTheme } from './runtime';
import { UiText } from './Typography';

// ---------------------------------------------------------------------------
// One form field: its label, the bordered box with the control inside, and
// one line under it (the error, or else the hint). The RN port of the web
// SDK's components/ui/field.tsx (user decision 2026-12-10); Flutter's is
// widgets/ui_field.dart.
//
// The box is the original field look (the input border, the page colour, the
// 12px corner, 48 tall). No decorative icon at its start: it only repeated the
// label (user decision 2026-12-11). Glyphs that show what a control does stay
// (the date's calendar, a picker's chevron, the phone's flag). It carries the
// states: the focus ring around it, the error colour on its edge.
// The control inside it goes bare: UiSelect, UiDateField, PhoneNumberInput and
// FieldTextInput read this field's context and drop their own box.
//
// The label convention: a required field has a plain label, an optional one
// the "Optional" pill. Never an asterisk. FieldLabel below draws it for every
// labelled input in the SDK, not only this boxed field.
// ---------------------------------------------------------------------------

/** Label to box, and the box's inner padding (web: space-y-2.5, px-3). */
const LABEL_GAP = 10;
const BOX_PADDING = 12;
const BOX_BORDER = 1;
/** The focus ring: 2 wide, 2 off the box (web: ring-2 ring-offset-2). */
const RING_WIDTH = 2;
const RING_OFFSET = 2;

/**
 * The field box's measures, for a control that draws its own boxes in the
 * same look (the code boxes, components/ContactCodeEntry.tsx): the border, the
 * focus ring's width and its offset outside the box, and the label's gap.
 */
export const FIELD_BOX = { border: BOX_BORDER, ringWidth: RING_WIDTH, ringOffset: RING_OFFSET, labelGap: LABEL_GAP } as const;

/** What a field hands the control inside its box. */
export interface FieldControl {
  /** The control's spoken name: the label, then "Optional" or "Required". */
  accessibilityLabel: string;
  /** The line under the box (the error, else the hint), read after the name. */
  accessibilityHint?: string;
  onFocus: () => void;
  onBlur: () => void;
  /** What a tap on the box's padding does: focus the text, open the picker. */
  setActivate: (activate: (() => void) | null) => void;
}

const FieldContext = createContext<FieldControl | null>(null);

/** The field around a control, or null when it stands alone (and keeps its own box). */
export function useFieldControl(): FieldControl | null {
  return useContext(FieldContext);
}

/**
 * When to show a field's error: not while the person is still typing their
 * first answer, only once they leave the field. A value already there when the
 * field appeared is judged straight away. The web SDK's useErrorAfterBlur.
 */
export function useErrorAfterBlur(prefilled: boolean): { shown: boolean; onBlur: () => void } {
  const [shown, setShown] = useState(() => errorShownAtStart(prefilled));
  const onBlur = useCallback(() => setShown(true), []);
  return { shown, onBlur };
}

/**
 * The pill beside an optional field's label: small, in the text colour on the
 * soft surface with a hairline edge, 8 from the label. Read with the field's
 * name (fieldAccessibilityLabel), so it is not read again on its own.
 */
export function OptionalTag({ text }: { text: string }): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View
      style={{
        marginStart: 8,
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.backgroundSecondary,
      }}
    >
      <UiText variant="label" color={colors.textDark} style={{ fontSize: 11, lineHeight: 16, fontWeight: '500' }}>
        {text}
      </UiText>
    </View>
  );
}

/**
 * A field's label row, the one convention for every input in the SDK (user
 * decision 2026-12-11): the label, then the "Optional" pill when the field may
 * be left empty, and 10 to the field. A required field's label is plain: never
 * an asterisk. UiField and UiInput use it with `spoken={false}`, since their
 * control carries the name; a picker or a group of choices that cannot is
 * named by the row itself (the label, then "Optional" or "Required").
 */
export function FieldLabel({
  label,
  aside,
  optional,
  required = false,
  spoken = true,
  variant = 'label',
  textStyle,
  gap = LABEL_GAP,
  children,
}: {
  label: string;
  /** A quieter word on the label's line, after it: "(where their ID was issued)". */
  aside?: string;
  /** The pill's text ("Optional"); null or absent when the field is required. */
  optional?: string | null;
  /** Spoken as "Required" after the label (the label itself stays plain). */
  required?: boolean;
  /** The row names the field to assistive technology; false when the control does. */
  spoken?: boolean;
  variant?: React.ComponentProps<typeof UiText>['variant'];
  textStyle?: React.ComponentProps<typeof UiText>['style'];
  /** Space under the row, to the field (10); 0 when something else follows first. */
  gap?: number;
  /** Shown under the label, before the gap: a line of help. */
  children?: React.ReactNode;
}): React.ReactElement {
  const t = useText();
  const { colors } = useTheme();
  const full = aside ? `${label} ${aside}` : label;
  const name = spokenFieldName(full, optional, required, t('general.field.required'));
  return (
    <View style={{ marginBottom: gap }}>
      <View
        {...(spoken
          ? { accessible: true, accessibilityRole: 'text' as const, accessibilityLabel: name }
          : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const })}
        style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}
      >
        <UiText variant={variant} style={[{ flexShrink: 1 }, textStyle]}>
          {label}
          {aside ? (
            <UiText variant="bodyMedium" color={colors.textSecondary}>
              {` ${aside}`}
            </UiText>
          ) : null}
        </UiText>
        {optional ? <OptionalTag text={optional} /> : null}
      </View>
      {children}
    </View>
  );
}

export interface UiFieldProps {
  label: string;
  /** The pill's text for an optional field ("Optional"); null or absent when required. */
  optional?: string | null;
  /** Shown under the box while there is no error. */
  hint?: string | null;
  /** The field's error; shown under the box once the person has left it. */
  error?: string | null;
  /** Draws the box's edge in the error colour without a message (a date after today). */
  invalid?: boolean;
  /** The value was there when the field appeared: its error shows at once. */
  prefilled?: boolean;
  /** Replaces the plain label (a label with an info button beside it). */
  labelSlot?: React.ReactNode;
  children: React.ReactNode;
}

export function UiField({
  label,
  optional,
  hint,
  error,
  invalid = false,
  prefilled = false,
  labelSlot,
  children,
}: UiFieldProps): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const [focused, setFocused] = useState(false);
  const check = useErrorAfterBlur(prefilled);
  const line = fieldLine(error, hint, check.shown);
  const shownError = line?.kind === 'error' ? line.text : null;
  const activateRef = useRef<(() => void) | null>(null);
  const checkBlur = check.onBlur;

  const accessibilityLabel = fieldAccessibilityLabel(label, optional, t('general.field.required'));
  const control = useMemo<FieldControl>(
    () => ({
      accessibilityLabel,
      accessibilityHint: line?.text,
      onFocus: () => setFocused(true),
      onBlur: () => {
        setFocused(false);
        checkBlur();
      },
      setActivate: (activate) => {
        activateRef.current = activate;
      },
    }),
    [accessibilityLabel, line?.text, checkBlur],
  );

  // A new error is announced without moving focus: Android reads the line's
  // live region; iOS has none, so it is spoken once here.
  useEffect(() => {
    if (shownError && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(shownError);
  }, [shownError]);

  return (
    <View>
      {/* The control carries the name (and the pill's word), so the label row
          is not read a second time on its own. */}
      {labelSlot ?? <FieldLabel label={label} optional={optional} spoken={false} gap={0} />}
      <View style={{ height: LABEL_GAP }} />
      {/* The whole box is the target: a tap on the padding reaches
          the field (focuses the text, opens the picker). The box itself is not
          an accessibility element; the control inside it is. */}
      <Pressable
        accessible={false}
        onPress={() => activateRef.current?.()}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: sizing.inputHeight,
          paddingHorizontal: BOX_PADDING,
          borderWidth: BOX_BORDER,
          borderColor: shownError || invalid ? colors.error : colors.border,
          borderRadius: radius.sm,
          backgroundColor: colors.background,
        }}
      >
        {focused ? (
          // Drawn outside the box, so the box never changes size on focus.
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -(BOX_BORDER + RING_OFFSET + RING_WIDTH),
              bottom: -(BOX_BORDER + RING_OFFSET + RING_WIDTH),
              start: -(BOX_BORDER + RING_OFFSET + RING_WIDTH),
              end: -(BOX_BORDER + RING_OFFSET + RING_WIDTH),
              borderWidth: RING_WIDTH,
              borderColor: colors.primary,
              borderRadius: radius.sm + RING_OFFSET + RING_WIDTH,
            }}
          />
        ) : null}
        <View style={{ flex: 1, alignSelf: 'stretch', justifyContent: 'center' }}>
          <FieldContext.Provider value={control}>{children}</FieldContext.Provider>
        </View>
      </Pressable>
      <View accessibilityLiveRegion="polite">
        {line?.kind === 'error' ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: LABEL_GAP }}>
            <View style={{ marginTop: 2 }}>
              <Icon name="alert" size={16} color={colors.error} />
            </View>
            <UiText variant="label" color={colors.error} style={{ flex: 1, fontWeight: '400' }}>
              {line.text}
            </UiText>
          </View>
        ) : line?.kind === 'hint' ? (
          // The control reads it as its hint, so it is not read twice.
          <UiText
            variant="bodySmall"
            accessibilityElementsHidden
            importantForAccessibility="no"
            style={{ marginTop: LABEL_GAP }}
          >
            {line.text}
          </UiText>
        ) : null}
      </View>
    </View>
  );
}
