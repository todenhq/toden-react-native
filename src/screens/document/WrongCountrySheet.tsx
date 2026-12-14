import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';

import { radius, spacing, withAlpha } from '../../config/theme';
import { useTheme } from '../../components/runtime';
import { UiText } from '../../components/Typography';
import { UiButton } from '../../components/UiButton';
import { FlagMark, hasCountryFlag } from '../../components/CountryFlag';
import { Icon } from '../../components/Icon';
import { FloatingSheet } from '../../components/glass/FloatingSheet';
import { SheetTitle } from '../../components/SheetParts';
import { wrongCountryDocumentCaption, type WrongCountryCopy } from '../../lib/documentCaptureCheck';
import { useText } from '../../i18n/useText';

// ─── A document from another country, in the house bottom sheet ──────────────
//
// User request 2026-12-01: the wrong-country answer comes up in a bottom
// sheet rather than inline under the photos, with a bigger flag. Nothing is
// wrong with the photos, the document is simply from somewhere else, so the
// sheet is calm: the flag of the country the document NAMES as its hero, one
// sentence on the way on, a side-by-side of the country picked and the
// document's own, then the ways on in order of how little they cost:
//
//   1. "Switch to {country}" (only when lib/documentCaptureCheck
//      documentCountrySwitch allows it): one tap, the server reuses the
//      reading it already made.
//   2. "Scan another document" ("Upload another document" when upload-only),
//      led by the PICKED country's flag: a fresh capture of the whole
//      document. The country is in the flag, not the words, so the label
//      fits a 320pt phone (user review 2026-12-01).
//   3. "Choose another country" (only when the flow has a country picker).
//
// Both country buttons lead with the flag as a 24 ringed mark (FlagMark).
// The comparison stacks each country as a centred column, flag over caption
// over name, the name on up to two lines, so "Central African Republic"
// still reads on a 320pt phone; a swap mark sits between the two flags.
//
// Closed without an answer, the footer keeps a one-line reminder
// (WrongCountryReminder) whose "See options" opens the sheet again. The words
// are fixed texts (lib/documentCaptureCheck), kept out of the customisable-text
// contract the SDKs are tested against, and translated through t(). The layout is the
// same on the web and Flutter SDKs.

const HERO = 64;
const PANEL_FLAG = 36;
/** The footer reminder's flag, beside one line of text. */
const REMINDER_FLAG = 32;
/** The flag leading each country button: a ringed mark, its ring 2 wide. */
const BUTTON_FLAG = 24;
const PANEL_RADIUS = radius.lg;
const SWAP_CHIP = 32;
const SWAP_ICON = 16;
/** Button labels shrink at most this far to stay on one line, then never clip. */
const BUTTON_MIN_FONT_SCALE = 0.85;
/** How long after opening VoiceOver/TalkBack is moved to the title: the sheet has to be on screen first. */
const FOCUS_DELAY_MS = 450;

export interface WrongCountryCountries {
  /** The ISO-2 country the applicant picked, and its name. */
  pickedCountry: string;
  pickedName: string;
  /** The ISO-2 country the document names and its name, or null when an older server did not say. */
  detectedCountry: string | null;
  detectedName: string | null;
}

export function WrongCountrySheet({
  visible,
  onClose,
  onDismiss,
  copy,
  countries,
  noun,
  switchCountry,
  onSwitchCountry,
  onRetakeDocument,
  onChangeCountry,
}: {
  visible: boolean;
  /** Closed without an answer: a drag down, the backdrop, the X or Android's back. */
  onClose: () => void;
  /** iOS: the sheet has gone (see CaptureCheckNotice, which runs the answer then). */
  onDismiss: () => void;
  copy: WrongCountryCopy;
  countries: WrongCountryCountries;
  /** What the document is called ("passport"), for the comparison caption. */
  noun: string;
  /** The country "Switch to" moves to, or null when the switch is not offered. */
  switchCountry: string | null;
  onSwitchCountry: () => void;
  onRetakeDocument: () => void;
  /** Back to the country picker; null when the flow has none (a locked country). */
  onChangeCountry: (() => void) | null;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const titleRef = useRef<View>(null);
  const { pickedCountry, pickedName, detectedCountry, detectedName } = countries;

  // Into the sheet, title first: the answer arrived without a tap, so a
  // screen reader user has to be told what came up and where they now are.
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      if (titleRef.current) AccessibilityInfo.sendAccessibilityEvent(titleRef.current, 'focus');
    }, FOCUS_DELAY_MS);
    return () => clearTimeout(timer);
  }, [visible]);

  return (
    <FloatingSheet visible={visible} onClose={onClose} onDismiss={onDismiss}>
      {/* The chip intro's opening (2026-12-02): the document's flag in two
          soft rings, then the title and its line, left-aligned. */}
      <View style={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 24 }}>
        <View
          style={{
            width: HERO + 24,
            height: HERO + 24,
            borderRadius: (HERO + 24) / 2,
            backgroundColor: `${colors.primary}14`,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <CountryMark country={detectedCountry} size={HERO} />
        </View>

        <View
          ref={titleRef}
          accessible
          accessibilityRole="header"
          accessibilityLabel={copy.title}
          style={{ marginTop: 16, alignSelf: 'stretch' }}
        >
          {/* No numberOfLines: the title wraps onto as many lines as it needs. */}
          <SheetTitle title={copy.title} color={colors.textDark} />
        </View>
        <UiText variant="bodyMedium" color={colors.textSecondary} style={{ marginTop: spacing.xs }}>
          {copy.body}
        </UiText>

        {detectedCountry && detectedName ? (
          <CountryComparison
            pickedCountry={pickedCountry}
            pickedName={pickedName}
            detectedCountry={detectedCountry}
            detectedName={detectedName}
            detectedCaption={wrongCountryDocumentCaption(noun, t)}
          />
        ) : null}

        <View style={{ marginTop: 24, gap: 8, alignSelf: 'stretch' }}>
          {copy.switchLabel && switchCountry ? (
            <UiButton
              label={copy.switchLabel}
              leading={
                hasCountryFlag(switchCountry) ? <FlagMark country={switchCountry} size={BUTTON_FLAG} /> : undefined
              }
              leadingIcon={hasCountryFlag(switchCountry) ? undefined : 'globe'}
              minimumFontScale={BUTTON_MIN_FONT_SCALE}
              accessibilityLabel={copy.switchLabel}
              accessibilityHint={t('uploadDocument.check.switchHint')}
              onPress={onSwitchCountry}
            />
          ) : null}
          <UiButton
            label={copy.retakeLabel}
            // The likeliest fix when there is no switch: lead with it then.
            variant={copy.switchLabel ? 'outline' : 'primary'}
            // The flag says which country the new document must be from.
            leading={
              hasCountryFlag(pickedCountry) ? <FlagMark country={pickedCountry} size={BUTTON_FLAG} /> : undefined
            }
            leadingIcon={hasCountryFlag(pickedCountry) ? undefined : 'globe'}
            minimumFontScale={BUTTON_MIN_FONT_SCALE}
            accessibilityLabel={copy.retakeLabel}
            accessibilityHint={t('uploadDocument.check.retakeHint', { picked: pickedName })}
            onPress={onRetakeDocument}
          />
          {onChangeCountry ? (
            <UiButton
              label={t('uploadDocument.check.chooseCountry')}
              variant="ghost"
              minimumFontScale={BUTTON_MIN_FONT_SCALE}
              accessibilityLabel={t('uploadDocument.check.chooseCountry')}
              accessibilityHint={t('uploadDocument.check.chooseCountryHint')}
              onPress={onChangeCountry}
            />
          ) : null}
        </View>
      </View>
    </FloatingSheet>
  );
}

/**
 * The country picked beside the country the document names, a swap mark
 * between: the whole mismatch at a glance, read as one sentence by a screen
 * reader. Each half is a centred column so a long name has the half's whole
 * width to wrap in.
 */
function CountryComparison({
  pickedCountry,
  pickedName,
  detectedCountry,
  detectedName,
  detectedCaption,
}: {
  pickedCountry: string;
  pickedName: string;
  detectedCountry: string;
  detectedName: string;
  detectedCaption: string;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  return (
    <View
      accessible
      accessibilityLabel={t('uploadDocument.check.comparisonAccessibility', {
        picked: pickedName,
        caption: detectedCaption,
        country: detectedName,
      })}
      style={{
        marginTop: 20,
        alignSelf: 'stretch',
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        padding: spacing.md,
        borderRadius: PANEL_RADIUS,
        backgroundColor: colors.surfaceSoft,
      }}
    >
      <ComparisonHalf country={pickedCountry} caption={t('uploadDocument.check.youChose')} name={pickedName} />
      <View
        style={{
          width: SWAP_CHIP,
          height: SWAP_CHIP,
          // Centred on the flags' row, not on the halves, whose names may run to two lines.
          marginTop: (PANEL_FLAG - SWAP_CHIP) / 2,
          borderRadius: SWAP_CHIP / 2,
          backgroundColor: colors.background,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="swap-horizontal" size={SWAP_ICON} color={colors.textSecondary} strokeWidth={2} />
      </View>
      <ComparisonHalf country={detectedCountry} caption={detectedCaption} name={detectedName} />
    </View>
  );
}

function ComparisonHalf({
  country,
  caption,
  name,
}: {
  country: string;
  caption: string;
  name: string;
}): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
      <CountryMark country={country} size={PANEL_FLAG} />
      <UiText
        variant="bodySmall"
        color={colors.textMuted}
        style={{ marginTop: 8, alignSelf: 'stretch', textAlign: 'center', fontSize: 12, lineHeight: 16 }}
      >
        {caption}
      </UiText>
      {/* Up to two lines, shrinking a touch before it would cut a long name short. */}
      <UiText
        variant="label"
        color={colors.textDark}
        numberOfLines={2}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        style={{ alignSelf: 'stretch', textAlign: 'center', fontSize: 14, lineHeight: 19, fontWeight: '500' }}
      >
        {name}
      </UiText>
    </View>
  );
}

/**
 * The footer once the sheet is closed without an answer: the mismatch in one
 * line and "See options" to open the sheet again. The sheet holds the ways on.
 */
export function WrongCountryReminder({
  title,
  detectedCountry,
  onSeeOptions,
}: {
  title: string;
  detectedCountry: string | null;
  onSeeOptions: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        borderRadius: PANEL_RADIUS,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.background,
      }}
    >
      <CountryMark country={detectedCountry} size={REMINDER_FLAG} />
      <UiText
        variant="label"
        color={colors.textDark}
        numberOfLines={2}
        style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 19, fontWeight: '600' }}
      >
        {title}
      </UiText>
      <Pressable
        onPress={onSeeOptions}
        accessibilityRole="button"
        accessibilityLabel={t('uploadDocument.check.seeOptions')}
        accessibilityHint={t('uploadDocument.check.seeOptionsHint')}
        hitSlop={8}
        style={({ pressed }) => ({
          minHeight: 44,
          justifyContent: 'center',
          paddingHorizontal: 4,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <UiText variant="label" color={colors.primary} style={{ fontSize: 14, fontWeight: '600' }}>
          {t('uploadDocument.check.seeOptions')}
        </UiText>
      </Pressable>
    </View>
  );
}

/**
 * A country's flag as the country sheets draw it (FlagMark), or, when the
 * country is not known (an older server) or has no flag to draw, a globe in
 * a circle of the organisation's tint at the same size.
 */
function CountryMark({ country, size }: { country: string | null; size: number }): React.ReactElement {
  const { colors } = useTheme();
  if (hasCountryFlag(country)) return <FlagMark country={country} size={size} />;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: withAlpha(colors.primary, 0.12, colors.background),
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name="globe" size={Math.round(size * 0.45)} color={colors.primary} />
    </View>
  );
}
