import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, View } from 'react-native';

import { spacing } from '../config/theme';
import { useText } from '../i18n/useText';
import {
  createUploadErrorSheet,
  uploadErrorSheetView,
  type UploadErrorActions,
  type UploadErrorSheetState,
} from '../lib/uploadError';
import { FloatingSheet } from './glass/FloatingSheet';
import { createExitQueue } from './viewfinder/photoMode';
import { useTheme } from './runtime';
import { SheetBody, SheetIntro } from './SheetParts';
import { UiButton } from './UiButton';

// ---------------------------------------------------------------------------
// The upload error sheet: what every upload path opens when a document did not
// reach us (user, 2026-12-12: an upload lost to a dropped connection showed
// nothing). The house sheet: the kind's icon in the error rings, the kind as
// the title (lib/uploadError.ts), what to do as its line, then Try again,
// which sends the same file, and Close, or Choose another file when the file
// itself is the problem. The pinned bar carries the close, as every sheet's.
//
// Closing changes nothing under it: the step keeps its file, its preview and a
// photo still waiting to save, so Try again needs no new pick. A MIRROR of the
// web SDK's components/UploadErrorSheet.tsx and Flutter's
// widgets/upload_error_sheet.dart.
// ---------------------------------------------------------------------------

export function UploadErrorSheet({
  state,
  onRetry,
  onSecondary,
  onClose,
  onDismiss,
}: {
  state: UploadErrorSheetState | null;
  onRetry: () => void;
  /** Close, or Choose another file (the view says which). */
  onSecondary: () => void;
  onClose: () => void;
  /** iOS: the sheet has gone, so the next action may open a modal. */
  onDismiss?: () => void;
}): React.ReactElement {
  const t = useText();
  const { colors } = useTheme();
  // The last state stays drawn while the sheet slides away.
  const shown = useRef<UploadErrorSheetState | null>(null);
  if (state) shown.current = state;
  const view = shown.current ? uploadErrorSheetView(shown.current) : null;
  const title = view ? t(view.titleKey) : '';
  const message = view ? (view.message ?? t(view.messageKey)) : '';

  // Said aloud as it opens, so a screen reader hears why the upload stopped.
  const announcement = state ? `${title}. ${message}` : null;
  useEffect(() => {
    if (announcement) AccessibilityInfo.announceForAccessibility(announcement);
  }, [state, announcement]);

  return (
    <FloatingSheet visible={state !== null} onClose={onClose} onDismiss={onDismiss} closeLabel={t('uploadError.close')}>
      {view ? (
        <SheetBody>
          <View accessibilityLiveRegion="assertive">
            <SheetIntro icon={view.icon} tone="error" title={title} description={message} />
          </View>
          <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
            {/* The retry arrow, as Flutter's (user, 2026-12-12). */}
            <UiButton label={t(view.primaryKey)} leadingIcon="refresh-ccw" onPress={onRetry} />
            <UiButton
              label={t(view.secondaryKey)}
              variant="ghost"
              labelColor={view.secondary === 'close' ? colors.textSecondary : undefined}
              onPress={onSecondary}
            />
          </View>
        </SheetBody>
      ) : null}
    </FloatingSheet>
  );
}

/**
 * A step's upload error sheet: `show(error, { retry, chooseAnother })` from the
 * upload's catch, and `sheet` rendered once in the step. Try again and Choose
 * another file close the sheet first and run the step's action once it has
 * gone (iOS will not present the next modal before).
 */
export function useUploadErrorSheet(): {
  show: (error: unknown, actions: UploadErrorActions) => void;
  sheet: React.ReactElement;
} {
  const [state, setState] = useState<UploadErrorSheetState | null>(null);
  const exits = useRef(createExitQueue(Platform.OS === 'ios')).current;
  const controller = useRef(createUploadErrorSheet(setState, exits.leave)).current;
  const show = useCallback(
    (error: unknown, actions: UploadErrorActions) => controller.show(error, actions),
    [controller],
  );
  const secondary = useCallback(() => {
    if (state && uploadErrorSheetView(state).secondary === 'chooseAnother') controller.chooseAnother();
    else controller.close();
  }, [controller, state]);
  const sheet = (
    <UploadErrorSheet
      state={state}
      onRetry={controller.retry}
      onSecondary={secondary}
      onClose={controller.close}
      onDismiss={exits.dismissed}
    />
  );
  return { show, sheet };
}
