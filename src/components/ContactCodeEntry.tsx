import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform, Pressable, TextInput, View, type LayoutChangeEvent } from 'react-native';

import { radius, sizing, spacing } from '../config/theme';
import { useTheme } from './runtime';
import { UiText } from './Typography';
import { UiInput } from './UiInput';
import { otpCodeFrom, otpPlaceholder } from '../lib/otp-code';
import { otpKeyboard, type OtpKeyboard } from '../lib/otp-keyboard';
import type { OtpInputStyle } from '../types/workflow';
import { useText } from '../i18n/useText';
import { useReduceMotion } from './StaggerIn';
import { codeCellMotion } from '../lib/contact-code-screen';
import { useCellMotion, useRingPosition, useShake } from './useCodeCellMotion';
import { FIELD_BOX, FieldLabel } from './UiField';

// ---------------------------------------------------------------------------
// The OTP code field.
//
// Which one renders — segmented boxes or a plain field — is the ORG's choice in
// the workflow builder (`inputStyle`), not the end user's.
//
// The segmented version is ONE hidden TextInput with boxes drawn over it, not
// N inputs with focus-juggling between them. That is what makes SMS autofill
// work (the platform fills a single field), makes paste work, and makes
// backspace behave — a per-box implementation breaks all three, and they are
// the three things people actually do with a code.
//
// Neither field carries a maxLength: it cuts a paste before anybody reads it, so
// "Your code is 123456" arrived as "Your c". The length is applied to the digits
// (lib/otp-code.ts). No Paste code button (user, 2026-12-13): the platform's
// one-time-code autofill and a paste into the field cover it.
//
// `alphanumeric` (the workflow's `alphanumericCode`) takes letters as well as
// digits, upper-cased, on a capitalising keyboard without autocorrect
// (lib/otp-keyboard.ts). Off, the field is the number pad it always was.
//
// Look (user, 2026-12-13, React Native): the form fields' surface, nothing new.
// Each box is UiField's box (the input border at its width, the page colour,
// the field corner), fixed in size and never stretched: as wide as a text
// input is tall (sizing.inputHeight), taller by spacing.md, the digits in
// heading1, 8 apart from the start edge (narrower only when the row cannot
// fit). An optional label is FieldLabel. Focus is UiField's focus: the
// primary ring drawn outside the focused box (FIELD_BOX), so no box resizes.
//
// Motion (lib/contact-code-screen.ts codeCellMotion, components/
// useCodeCellMotion.ts): a typed character pops in (scale 0.85 to 1, fading
// in, 160 ms), a paste or autofill cascades left to right 35 ms apart, a
// deleted one fades out in 100 ms, the ring glides to the next box, and a
// wrong code shakes the row (300 ms, 8pt) with the error tint; a correct code
// tints the boxes in the success colour. A wrong code is felt as a light tap
// (the haptics helper offers no error pattern). Transform and opacity only, on
// the native driver, so nothing shifts and input never waits. Reduced motion:
// none of it, only the colours. The one hidden input and its name are unchanged.
// ---------------------------------------------------------------------------

export function ContactCodeEntry({
  code,
  onChange,
  codeLength,
  style,
  disabled,
  onComplete,
  alphanumeric = false,
  label,
  wrongCodes = 0,
  verified = false,
}: {
  code: string;
  onChange: (code: string) => void;
  codeLength: number;
  /** Config-driven field style ('segmented' default). */
  style: OtpInputStyle;
  disabled?: boolean;
  /** Fires with the full code once the last slot fills (auto-submit). */
  onComplete?: (code: string) => void;
  /** Letters as well as digits (config `alphanumericCode`); off by default. */
  alphanumeric?: boolean;
  /** The code screen's visible label ("6-digit code"), over the boxes or as the text field's helper. */
  label?: string;
  /** Wrong codes so far: each new one shakes the boxes and tints them in the error colour. */
  wrongCodes?: number;
  /** The code was right: the boxes take the success colour. */
  verified?: boolean;
}): React.ReactElement {
  const t = useText();
  const { colors } = useTheme();
  const apply = (next: string): void => {
    // A disabled field takes nothing: not a paste, not an autofill that
    // slips through, and never an auto-submit (a used-up code, for one).
    if (disabled) return;
    onChange(next);
    if (next.length === codeLength) onComplete?.(next);
  };
  const keyboard = otpKeyboard(alphanumeric);
  const handle = (raw: string): void => apply(otpCodeFrom(raw, code, codeLength, alphanumeric));

  if (style === 'text') {
    return (
      <View>
        <UiInput
          label={t('contact.code.label')}
          required
          helper={label}
          value={code}
          onChangeText={handle}
          placeholder={otpPlaceholder(codeLength, alphanumeric)}
          {...keyboard}
          editable={!disabled}
          autoFocus
        />
      </View>
    );
  }

  return (
    <View>
      {/* The fields' label; not read on its own, the hidden input carries it in its name. */}
      {label ? <FieldLabel label={label} spoken={false} /> : null}
      <SegmentedCode
        code={code}
        onChangeText={handle}
        codeLength={codeLength}
        disabled={disabled}
        keyboard={keyboard}
        label={label}
        wrongCodes={wrongCodes}
        verified={verified}
      />
    </View>
  );
}

/** A box's width: the text inputs' height, so a box is never stretched (narrower only when the row cannot fit). */
export const OTP_BOX_WIDTH = sizing.inputHeight;
/** A box's height: taller than a text input, so the digits have room (user, 2026-12-13). */
export const OTP_BOX_HEIGHT = sizing.inputHeight + spacing.md;
/** The gap between boxes. */
export const OTP_BOX_GAP = spacing.sm;
/** UiField's focus ring reaches this far outside the box: drawn over, never laid out. */
const RING = FIELD_BOX.border + FIELD_BOX.ringOffset + FIELD_BOX.ringWidth;

function SegmentedCode({
  code,
  onChangeText,
  codeLength,
  disabled,
  keyboard,
  label,
  wrongCodes,
  verified,
}: {
  code: string;
  onChangeText: (raw: string) => void;
  codeLength: number;
  disabled?: boolean;
  keyboard: OtpKeyboard;
  label?: string;
  wrongCodes: number;
  verified: boolean;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const inputRef = useRef<TextInput>(null);
  const reduceMotion = useReduceMotion();
  const motion = useMemo(() => codeCellMotion(reduceMotion), [reduceMotion]);
  const cells = useCellMotion(code, codeLength, motion);
  const shake = useShake(wrongCodes, motion);
  const [focused, setFocused] = useState(false);
  const [rowWidth, setRowWidth] = useState(0);
  // The error tint stays from a wrong code until the person types again.
  const [wrongTint, setWrongTint] = useState(false);
  useEffect(() => {
    if (wrongCodes > 0) setWrongTint(true);
  }, [wrongCodes]);
  useEffect(() => {
    if (code.length > 0) setWrongTint(false);
  }, [code.length]);
  const tone = verified ? colors.success : wrongTint ? colors.error : null;
  // Fixed-width boxes from the start edge, narrower only when the width cannot hold them all.
  const cellWidth = rowWidth > 0 ? Math.min(OTP_BOX_WIDTH, (rowWidth - OTP_BOX_GAP * (codeLength - 1)) / codeLength) : OTP_BOX_WIDTH;
  const active = Math.min(code.length, codeLength - 1);
  const ring = useRingPosition(active, cellWidth + OTP_BOX_GAP, motion);
  const showFocus = focused && !disabled && !verified && code.length < codeLength;

  return (
    <View>
      <Animated.View
        style={{ transform: [{ translateX: shake }] }}
        onLayout={(e: LayoutChangeEvent) => setRowWidth(e.nativeEvent.layout.width)}
      >
        <Pressable
          onPress={() => inputRef.current?.focus()}
          accessibilityRole="none"
          style={{
            // A code is a run of digits, read left to right in every language:
            // the boxes fill from the left in a right-to-left flow too.
            direction: 'ltr',
            flexDirection: 'row',
            gap: OTP_BOX_GAP,
            alignSelf: 'flex-start',
          }}
        >
          {Array.from({ length: codeLength }, (_, i) => {
            const value = cells.values[i];
            return (
              // Every box the same: one width, one height, one border width. Focus and the
              // tints change colours only, so the last box can never be the odd one out.
              <View
                key={i}
                testID={`contact-code-box-${i}`}
                style={{
                  width: cellWidth,
                  height: OTP_BOX_HEIGHT,
                  borderRadius: radius.sm,
                  borderWidth: FIELD_BOX.border,
                  borderColor: tone ?? colors.border,
                  backgroundColor: tone ? `${tone}14` : colors.background,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Animated.View
                  style={value ? {
                    opacity: value,
                    transform: [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [motion.popFrom, 1] }) }],
                  } : undefined}
                >
                  <UiText variant="heading1" color={tone ?? colors.textDark}>{code[i] ?? cells.ghost[i] ?? ''}</UiText>
                </Animated.View>
              </View>
            );
          })}
          {showFocus ? (
            // UiField's focus ring, outside the focused box and over the row: it takes no
            // room, and glides to the next box as the code fills.
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: -RING,
                top: -RING,
                width: cellWidth + RING * 2,
                height: OTP_BOX_HEIGHT + RING * 2,
                borderRadius: radius.sm + FIELD_BOX.ringOffset + FIELD_BOX.ringWidth,
                borderWidth: FIELD_BOX.ringWidth,
                borderColor: colors.primary,
                transform: [{ translateX: ring }],
              }}
            />
          ) : null}
        </Pressable>
      </Animated.View>

      {/* One real input behind the boxes: the platform's SMS autofill targets a
          single field, and paste/backspace only behave against one value. It is
          positioned over the boxes (not display:none) because a zero-size or
          hidden input is skipped by autofill on both platforms. The caret is
          tinted away rather than caretHidden, which takes iOS's Paste menu
          with it. */}
      <TextInput
        ref={inputRef}
        value={code}
        onChangeText={onChangeText}
        {...keyboard}
        textContentType="oneTimeCode"
        // The platform's code autofill: iOS reads oneTimeCode, Android the SMS one-time code.
        autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
        editable={!disabled}
        autoFocus
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        selectionColor="transparent"
        cursorColor="transparent"
        accessibilityLabel={label ? `${t('contact.code.label')}, ${label}` : t('contact.code.label')}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          opacity: 0.01,
          color: 'transparent',
          textAlign: 'center',
        }}
      />
    </View>
  );
}
