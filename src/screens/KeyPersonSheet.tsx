import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, useWindowDimensions, View } from 'react-native';

import { spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { UiButton } from '../components/UiButton';
import { FloatingSheet } from '../components/glass/FloatingSheet';
import { SheetScrollView } from '../components/glass/sheetChrome';
import { KeyPersonForm } from './KeyPersonForm';
import { isKeyPersonRowValid, type KeyPersonEntry } from '../config/keyPeople';
import type { KeyPeopleSection as SectionKey } from '../config/keyPeopleSections';
import type { KeyPersonRole } from '../types/business';
import { useText } from '../i18n/useText';

/** What the sheet calls itself, per the section that opened it (text keys). */
const ADD_TITLES: Record<SectionKey, string> = {
  ubos: 'keyPeople.sheet.addUbo',
  shareholders: 'keyPeople.sheet.addShareholder',
  representatives: 'keyPeople.sheet.addRepresentative',
};

// ---------------------------------------------------------------------------
// The add/edit key-person sheet. The list step stays a clean stack of summary
// cards; the FORM lives here — the same liquid-glass FloatingSheet every other
// picker in the SDK rides (handle, glass surface, swipe-down), so the two
// sheet kinds feel like one system. Editing adds a visually separated
// destructive "Remove this person" beneath the save (never beside it — HIG
// destructive separation).
//
// Keyboard handling mirrors DialCodePicker: the sheet is lifted above the keys
// and sized against the space that remains, so the focused field is never
// underneath the keyboard.
//
// Save is enabled once the draft is valid (including a REQUIRED email when the
// workflow demands one for the role). A combined-ownership overshoot WARNS
// here but never blocks saving — the fix may live on a different person's %,
// and trapping the user inside this sheet would force them to discard their
// work to go adjust it.
// ---------------------------------------------------------------------------

export function KeyPersonSheet({
  mode,
  section,
  corporateKyb = false,
  initial,
  uboThreshold,
  otherPctTotal,
  emailRequiredFor,
  onSave,
  onRemove,
  onClose,
}: {
  mode: 'add' | 'edit';
  /** The section whose add-tile or card opened the sheet. */
  section: SectionKey;
  /** The workflow sends corporate shareholders their own KYB application. */
  corporateKyb?: boolean;
  initial: KeyPersonEntry;
  uboThreshold?: number;
  /** Sum of every OTHER person's ownership % — for the combined warning. */
  otherPctTotal: number;
  /** Roles whose email is mandatory (they are sent a verification link). */
  emailRequiredFor?: ReadonlySet<KeyPersonRole>;
  onSave: (entry: KeyPersonEntry) => void;
  /** Edit mode only — removes the person and closes. */
  onRemove?: () => void;
  onClose: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const { height: screenHeight } = useWindowDimensions();
  const [draft, setDraft] = useState<KeyPersonEntry>(initial);
  const [keyboard, setKeyboard] = useState(0);

  useEffect(() => {
    // iOS reports 'will' events early enough to resize before the keys land;
    // Android only emits 'did'.
    const show = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hide = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const shown = Keyboard.addListener(show, (e) => setKeyboard(e.endCoordinates.height));
    const hidden = Keyboard.addListener(hide, () => setKeyboard(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  const available = screenHeight - keyboard;
  const maxHeight = Math.min(available * 0.92, screenHeight * 0.85);

  const draftPct = Number(draft.ownershipPct);
  const combinedTotal =
    draft.ownershipPct.trim() !== '' && Number.isFinite(draftPct)
      ? otherPctTotal + draftPct
      : otherPctTotal;
  const fmtPct = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  const combinedPctError =
    combinedTotal > 100
      ? t('keyPeople.form.ownership.combinedError', { total: fmtPct(combinedTotal), over: fmtPct(combinedTotal - 100) })
      : null;

  const canSave =
    isKeyPersonRowValid(draft, emailRequiredFor ?? new Set()) && draft.name.trim().length >= 2;

  return (
    <FloatingSheet
      visible
      onClose={onClose}
      maxHeight={maxHeight}
      // Ride above a raised keyboard — this sheet is a form.
      bottomOffset={keyboard}
      closeLabel={t('keyPeople.sheet.close')}
      title={mode === 'add' ? t(ADD_TITLES[section]) : t(draft.isCorporate ? 'keyPeople.sheet.editCompany' : 'keyPeople.sheet.editPerson')}
      // Its scroll view is the body under the pinned bar; the title scrolls in it.
      scroll={false}
    >
      <SheetScrollView
        bounces={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}
      >
        <KeyPersonForm
          entry={draft}
          section={section}
          corporateKyb={corporateKyb}
          onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
          uboThreshold={uboThreshold}
          combinedPctError={combinedPctError}
          emailRequiredFor={emailRequiredFor}
        />
      </SheetScrollView>

      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md }}>
        <UiButton
          label={
            mode === 'add'
              ? draft.isCorporate
                ? t('keyPeople.sheet.addCompany')
                : t('keyPeople.sheet.addPerson')
              : t('keyPeople.sheet.save')
          }
          onPress={canSave ? () => onSave(draft) : undefined}
          disabled={!canSave}
        />
        {mode === 'edit' && onRemove ? (
          <Pressable
            onPress={onRemove}
            accessibilityRole="button"
            accessibilityLabel={t('keyPeople.sheet.removePerson')}
            style={({ pressed }) => ({
              height: 44,
              alignItems: 'center',
              justifyContent: 'center',
              marginTop: spacing.xs,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <UiText variant="bodyMedium" color={colors.error} style={{ fontWeight: '600' }}>
              {draft.isCorporate ? t('keyPeople.sheet.removeCompany') : t('keyPeople.sheet.removePerson')}
            </UiText>
          </Pressable>
        ) : null}
      </View>
    </FloatingSheet>
  );
}
