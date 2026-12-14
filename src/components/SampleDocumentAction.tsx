import React, { useState } from 'react';
import { Image, View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme } from './runtime';
import { UiText } from './Typography';
import { UiButton } from './UiButton';
import { FloatingSheet } from './glass/FloatingSheet';
import { SheetBody, SheetCard, SheetRow, SheetTitle } from './SheetParts';
import { useSampleDocuments } from './useSampleDocuments';
import { useText } from '../i18n/useText';
import {
  backSampleFor, downloadSample, samplesForInput, type PickedSample, type SampleDocument, type SampleInput,
} from '../lib/sampleDocuments';

export interface SampleDocumentActionProps {
  input: SampleInput;
  /** The picked sample, and for an ID card's front the matching back as the second entry when `withBack` is set. */
  onPick: (picked: PickedSample[]) => void;
  withBack?: boolean;
  disabled?: boolean;
}

/**
 * "Use a sample document", beside a document input, in Sandbox only (the
 * server's list is empty anywhere else, so this renders nothing). One sample
 * for the input is used at once; more open a small sheet. A secondary action:
 * the capture stays the screen's main one. Mirrors the web SDK's component.
 */
export function SampleDocumentAction({ input, onPick, withBack = false, disabled }: SampleDocumentActionProps): React.ReactElement | null {
  const t = useText();
  const { colors } = useTheme();
  const samples = useSampleDocuments();
  const fitting = samplesForInput(samples, input);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  if (fitting.length === 0) return null;

  const use = async (sample: SampleDocument): Promise<void> => {
    setLoading(true);
    setFailed(false);
    try {
      const back = withBack ? backSampleFor(samples, sample) : null;
      const picked = await Promise.all([sample, ...(back ? [back] : [])].map((s) => downloadSample(s)));
      setOpen(false);
      onPick(picked);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const start = (): void => {
    if (fitting.length === 1) void use(fitting[0]!);
    else setOpen(true);
  };

  return (
    <View style={{ marginTop: spacing.sm }}>
      <UiButton
        label={t('uploadDocument.sample.use')}
        variant="ghost"
        leadingIcon="flask"
        loading={loading}
        disabled={disabled}
        onPress={start}
      />
      {failed && !open ? (
        <UiText variant="bodySmall" color={colors.error} style={{ textAlign: 'center', marginTop: spacing.xs }} accessibilityRole="alert">
          {t('uploadDocument.sample.failed')}
        </UiText>
      ) : null}
      <FloatingSheet visible={open} onClose={() => setOpen(false)}>
        <SheetBody>
          <SheetTitle title={t('uploadDocument.sample.pickerTitle')} accessibilityRole="header" />
          <UiText variant="body" color={colors.textSecondary} style={{ marginTop: spacing.xs, marginBottom: spacing.md }}>
            {t('uploadDocument.sample.pickerBody')}
          </UiText>
          <SheetCard>
            {fitting.map((sample, i) => (
              <SheetRow
                key={sample.id}
                first={i === 0}
                leading={
                  <Image
                    source={{ uri: sample.imageUrl }}
                    accessibilityIgnoresInvertColors
                    resizeMode="contain"
                    style={{ width: 56, height: 56, borderRadius: radius.xs, backgroundColor: colors.background }}
                  />
                }
                title={sample.label}
                onPress={loading ? undefined : () => void use(sample)}
              />
            ))}
          </SheetCard>
          {failed ? (
            <UiText variant="bodySmall" color={colors.error} style={{ marginTop: spacing.sm }} accessibilityRole="alert">
              {t('uploadDocument.sample.failed')}
            </UiText>
          ) : null}
          <View style={{ marginTop: spacing.sm }}>
            <UiButton label={t('common.cancel')} variant="ghost" labelColor={colors.textSecondary} onPress={() => setOpen(false)} />
          </View>
        </SheetBody>
      </FloatingSheet>
    </View>
  );
}
