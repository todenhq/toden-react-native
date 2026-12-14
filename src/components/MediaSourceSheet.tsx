import React, { useRef } from 'react';
import { Platform, View } from 'react-native';

import { spacing } from '../config/theme';
import { type IconName } from './Icon';
import { useTheme } from './runtime';
import { UiText } from './Typography';
import { FloatingSheet } from './glass/FloatingSheet';
import { SheetBody, SheetCard, SheetRow, SheetTitle } from './SheetParts';
import { UiButton } from './UiButton';
import { useText } from '../i18n/useText';

/**
 * The SDK's own "where is the document?" sheet.
 *
 * Replaces `ActionSheetIOS` / `Alert.alert`, which were the two NATIVE
 * choosers — grey system UI with bare uppercase labels, dropped into the
 * middle of an otherwise fully branded flow. A verification flow trades on
 * looking deliberate; one stock OS dialog in the middle of it reads as a seam,
 * and on Android the three-button alert didn't even look like a chooser.
 *
 * Same presentation grammar as the SDK's other sheets (select, date picker):
 * bottom card, backdrop dismiss, org palette, one icon per option so the three
 * sources are scannable without reading.
 */
export interface MediaSourceOption {
  icon: IconName;
  label: string;
  /** One line of what picking this means — the scannable part. */
  caption: string;
  onPress: () => void;
}

export function MediaSourceSheet({
  open,
  title,
  options,
  onClose,
}: {
  open: boolean;
  title: string;
  options: MediaSourceOption[];
  onClose: () => void;
}): React.ReactElement | null {
  const { colors } = useTheme();
  const t = useText();

  // iOS: a picker (photo library / files / camera) is a view controller, and
  // UIKit REFUSES to present one while this sheet's own modal is still
  // animating its dismissal — which is precisely when a "close then run the
  // picker" handler runs. So the chosen action is parked and executed from
  // the Modal's `onDismiss`, the callback that fires only after the
  // dismissal has fully completed. That is also why the Modal stays MOUNTED
  // (`visible` instead of an early null return): unmounting skips the
  // dismiss lifecycle and onDismiss never fires. Android pickers are
  // separate activities with no such conflict, so they run immediately.
  const pendingRef = useRef<(() => void) | null>(null);
  const choose = (action: () => void): void => {
    if (Platform.OS === 'ios') {
      pendingRef.current = action;
      onClose();
      return;
    }
    onClose();
    action();
  };

  return (
    <FloatingSheet
      visible={open}
      onClose={onClose}
      onDismiss={() => {
        const run = pendingRef.current;
        pendingRef.current = null;
        run?.();
      }}
    >
      {/* The chip intro's language (2026-12-02): the title left-aligned,
          the sources as one soft grouped card with round tinted tiles,
          running to the sheet's edges (2026-12-11). */}
      <SheetBody>
        <SheetTitle title={title} accessibilityRole="header" style={{ marginBottom: spacing.md }} />
        <SheetCard>
          {options.map((o, i) => (
            <SheetRow
              key={o.label}
              first={i === 0}
              icon={o.icon}
              title={o.label}
              caption={o.caption}
              onPress={() => choose(o.onPress)}
            />
          ))}
        </SheetCard>
        <View style={{ marginTop: spacing.sm }}>
          <UiButton label={t('common.cancel')} variant="ghost" labelColor={colors.textSecondary} onPress={onClose} />
        </View>
      </SheetBody>
    </FloatingSheet>
  );
}
