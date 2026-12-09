import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { spacing } from '../config/theme';
import { FloatingSheet } from '../components/glass/FloatingSheet';
import { SHEET_BODY, SheetIntro, SheetNote } from '../components/SheetParts';
import { UiButton } from '../components/UiButton';
import { useText } from '../i18n/useText';

// Shown when the applicant taps Done while key people still owe a check.
//
// The invite links live on THIS success screen, and on mobile the screen dies
// with the app: once closed, the applicant has no way back to the links unless
// the org re-sends them. The session's own hosted web page is the way back —
// the same rehydrated success screen, alive for as long as the invites are —
// so the one moment to hand it over is the moment they leave.

export function KeepLinksSheet({
  open,
  url,
  onClose,
  onDone,
}: {
  open: boolean;
  url: string;
  /** Dismiss the sheet only (they are staying on the success screen). */
  onClose: () => void;
  /** Close the sheet AND the flow (they are done here). */
  onDone: () => void;
}): React.ReactElement {
  const [copied, setCopied] = useState(false);
  const t = useText();

  return (
    <FloatingSheet visible={open} onClose={onClose}>
      {/* The chip intro's opening and note (2026-12-02). */}
      <View style={SHEET_BODY}>
        <SheetIntro icon="globe" title={t('result.keepLinks.title')} />
        <View style={{ height: spacing.md }} />
        <SheetNote
          icon="triangle-alert"
          tone="warning"
          text={t('result.keepLinks.note')}
        />
        <View style={{ height: spacing.lg }} />
        <View style={{ width: '100%', gap: spacing.sm }}>
          <UiButton
            label={t('result.keepLinks.open')}
            leadingIcon="globe"
            onPress={() => void Linking.openURL(url).catch(() => undefined)}
          />
          <UiButton
            label={copied ? t('result.keepLinks.copied') : t('result.keepLinks.copy')}
            variant="outline"
            leadingIcon={copied ? 'check' : 'copy'}
            onPress={() => {
              void Clipboard.setStringAsync(url)
                .then(() => setCopied(true))
                .catch(() => undefined);
            }}
          />
          <UiButton label={t('result.keepLinks.done')} variant="ghost" onPress={onDone} />
        </View>
      </View>
    </FloatingSheet>
  );
}
