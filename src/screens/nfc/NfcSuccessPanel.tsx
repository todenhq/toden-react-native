import React, { useMemo, useState } from 'react';
import { Image, View } from 'react-native';

import { radius, spacing } from '../../config/theme';
import { useTheme } from '../../components/runtime';
import { UiText } from '../../components/Typography';
import { UiButton } from '../../components/UiButton';
import { StaggerIn } from '../../components/StaggerIn';
import { Icon } from '../../components/Icon';
import { useText } from '../../i18n/useText';
import { inSentence } from '../../components/readyPrimerContent';
import { useChipPortrait } from './useChipPortrait';
import { NfcScannedSummary } from './NfcScannedSummary';
import { parseDg1, type EmrtdReadResult } from '../../emrtd';
import type { MrzScan } from '../../mrz/parse';

// ---------------------------------------------------------------------------
// "Chip read successfully".
//
// The read used to advance silently, which gave the user nothing to show for
// the one step that asks them to hold a phone against a passport.
//
// The chip's OWN portrait is the confirmation when we can show it: it is the
// issuing government's photo of the holder, which is a far stronger signal
// than a tick. Most passports store it as JPEG 2000, which React Native cannot
// decode, so the generic mark is the ordinary case rather than a failure — the
// read stands either way and the bytes still go to the server.
// ---------------------------------------------------------------------------

export function NfcSuccessPanel({
  documentName,
  result,
  mrz,
  onContinue,
  onRescan,
}: {
  /** The chip read; null for a mocked read (MockedChipRead.tsx), which has no
   *  portrait and nothing missing to warn about. */
  result: EmrtdReadResult | null;
  mrz: MrzScan | null;
  /** The chosen ID's short name: "These details come from your passport’s secure chip." */
  documentName?: string;
  onContinue: () => void;
  onRescan: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const portraitUri = useChipPortrait(result?.dg2);
  // A URI that turns out unrenderable (a corrupt slice, a format the Image
  // component rejects) must degrade to the generic mark, not an empty circle.
  const [portraitBroken, setPortraitBroken] = useState(false);
  const portrait = portraitBroken ? null : portraitUri;
  // Once the chip has been read, IT is the source — see emrtd/dg1.ts. The
  // camera scan stays as the fallback for a chip whose DG1 we could not parse,
  // so a read that otherwise worked still shows something.
  const chip = useMemo(() => (result ? parseDg1(result.dg1) : null), [result]);
  const holder = chip ?? mrz;

  return (
    // As the success screen is laid out (SubmittedSuccess): the confirmation
    // at the top, the action at the foot of the sheet (redesign 2026-12-02).
    <View style={{ flex: 1, justifyContent: 'space-between' }}>
      <View style={{ alignItems: 'center', marginBottom: spacing.lg }}>
        <View style={{ height: spacing.lg }} />
        {/* The chip's own portrait: the issuing government's photo of the
            holder, a far stronger confirmation than a tick. Ringed, with the
            tick riding on it, so the screen says "read" and "this is who it
            says" at once. */}
        <StaggerIn>
          <View
            style={{
              width: PORTRAIT + 2 * RING_GAP,
              height: PORTRAIT + 2 * RING_GAP,
              borderRadius: (PORTRAIT + 2 * RING_GAP) / 2,
              borderWidth: 2,
              borderColor: `${colors.success}66`,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {portrait ? (
              <Image
                source={{ uri: portrait }}
                accessibilityLabel={t('nfc.success.portrait')}
                style={{
                  width: PORTRAIT - 2 * RING_GAP,
                  height: PORTRAIT - 2 * RING_GAP,
                  borderRadius: (PORTRAIT - 2 * RING_GAP) / 2,
                  backgroundColor: colors.backgroundSecondary,
                }}
                resizeMode="cover"
                onError={() => {
                  if (__DEV__) console.log('[myaza] chip portrait: Image failed to render the URI');
                  setPortraitBroken(true);
                }}
              />
            ) : (
              // No renderable portrait (most chips store JPEG 2000): the chip's
              // mark at the same size, so the layout does not jump.
              <View
                style={{
                  width: PORTRAIT - 2 * RING_GAP,
                  height: PORTRAIT - 2 * RING_GAP,
                  borderRadius: (PORTRAIT - 2 * RING_GAP) / 2,
                  backgroundColor: `${colors.primary}14`,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="nfc" size={48} color={colors.primary} />
              </View>
            )}
            <View
              style={{
                position: 'absolute',
                end: 2,
                bottom: 2,
                width: BADGE,
                height: BADGE,
                borderRadius: BADGE / 2,
                backgroundColor: colors.success,
                alignItems: 'center',
                justifyContent: 'center',
                // Punched out of the portrait rather than floating over it.
                borderWidth: 3,
                borderColor: colors.background,
              }}
            >
              <Icon name="check" size={18} color="#FFFFFF" />
            </View>
          </View>
        </StaggerIn>

        <View style={{ height: spacing.lg }} />
        <StaggerIn delayMs={160}>
          <UiText variant="heading1" accessibilityRole="header" style={{ textAlign: 'center' }}>
            {t('nfc.chipRead')}
          </UiText>
        </StaggerIn>
        <View style={{ height: spacing.sm }} />
        <StaggerIn delayMs={260}>
          <UiText variant="bodyMedium" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {holder
              ? t('nfc.success.fromChip', { document: inSentence(documentName ?? t('idType.name.document')) })
              : t('nfc.success.read', { document: inSentence(documentName ?? t('idType.name.document')) })}
          </UiText>
        </StaggerIn>

        {/* Said plainly rather than hidden: without the signed security object
            the server cannot verify the chip data against the issuer, so the
            read is worth materially less, and only the person can retry it. */}
        {result && !result.sod ? (
          <StaggerIn delayMs={320}>
            <View
              accessible
              accessibilityRole="alert"
              style={{
                marginTop: spacing.md,
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: spacing.sm,
                padding: spacing.md,
                borderRadius: radius.md,
                backgroundColor: colors.warningBg,
              }}
            >
              <Icon name="alert" size={18} color={colors.warning} />
              <UiText variant="bodySmall" color={colors.textDark} style={{ flex: 1 }}>
                {t('nfc.success.noSecurityFile')}
              </UiText>
            </View>
          </StaggerIn>
        ) : null}

        {/* What was read, shown back: the same card the screen before the read
            shows, now with the chip's own values, a stronger check. */}
        {holder ? (
          <StaggerIn delayMs={380} stretch>
            <View style={{ marginTop: spacing.xl }}>
              <NfcScannedSummary scan={holder} source={chip ? 'chip' : 'camera'} />
            </View>
          </StaggerIn>
        ) : null}
      </View>

      <StaggerIn delayMs={520} stretch>
        <View>
          <UiButton label={t('common.continue')} onPress={onContinue} />
          {result && !result.sod ? (
            <>
              <View style={{ height: spacing.sm }} />
              <UiButton label={t('nfc.success.scanAgain')} variant="ghost" onPress={onRescan} />
            </>
          ) : null}
        </View>
      </StaggerIn>
    </View>
  );
}

/** Portrait ring's diameter. Large enough to read a face at arm's length. */
const PORTRAIT = 140;
/** The space between the ring and the photo. */
const RING_GAP = 4;
/** The success mark overlapping its lower-right corner. */
const BADGE = 36;
