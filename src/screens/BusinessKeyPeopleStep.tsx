import React, { useState, useMemo } from 'react';
import { View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useFlowState, useVerificationConfig, useVerificationStore, useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { UiButton } from '../components/UiButton';
import { useText } from '../i18n/useText';
import { DashedBorder } from '../components/DashedBorder';
import { KeyPeopleSectionsList } from './KeyPeopleSectionsList';
import { KeyPersonSheet } from './KeyPersonSheet';
import { keyPeopleMinEntries } from '../config/businessSteps';
import {
  keyPeopleRequireEmail,
  emptyKeyPerson,
  invalidKeyPersonRows,
  isKeyPersonRowValid,
  MAX_KEY_PEOPLE_ROWS,
  type KeyPersonEntry,
} from '../config/keyPeople';
import { keyPeopleRequireOwnership } from '../config/keyPersonStake';
import { SECTION_ROLE, type KeyPeopleSection as SectionKey } from '../config/keyPeopleSections';
import { defaultUboThreshold, keyPeopleSectionList } from '../config/keyPeopleSectionDefs';
import { useKeyPeoplePrefill } from './useKeyPeoplePrefill';
import { KeyPeopleDocumentsNote } from './KeyPeopleDocumentsNote';
import { KeyPeopleReadingScreen } from './KeyPeopleReadingScreen';
import { useReadingScreen } from './useReadingScreen';

// ---------------------------------------------------------------------------
// The key-people step, sectioned: Beneficial owners / Shareholders /
// Directors & representatives, each with a plain-language definition, its own
// add-tile, and quick-add chips that grant a person already entered another
// hat. The sections are VIEWS over one shared list (keyPeopleSections.ts):
// one human can hold several roles, exactly as the register files them, and
// a stake at the threshold moves them up on screen exactly as the server
// will escalate them at submit.
//
// The registry lookup discovers people too, and the server reconciles the
// two: someone the registry names who the applicant did NOT list is flagged
// `undisclosed` — what the applicant chooses to omit is evidence.
// ---------------------------------------------------------------------------

type SheetState = { mode: 'add' | 'edit'; section: SectionKey; index?: number } | null;

/** "List at least N people", one sentence per count and progress. */
const MINIMUM_HINT_KEYS = {
  one: { plain: 'keyPeople.hints.minimumOne', progress: 'keyPeople.hints.minimumOneProgress' },
  many: { plain: 'keyPeople.hints.minimumMany', progress: 'keyPeople.hints.minimumManyProgress' },
} as const;

export function BusinessKeyPeopleStep(): React.ReactElement {
  const config = useVerificationConfig();
  const t = useText();
  const store = useVerificationStore();
  const { colors } = useTheme();
  const rows = useFlowState((s) => s.businessApplication.keyPeople);
  const uboUnidentifiable = useFlowState((s) => s.businessApplication.uboUnidentifiable);
  const registryCountry = useFlowState((s) => s.business.country);
  // Owners can still be added by hand; the register's arrive later.
  const ownershipPending = useFlowState((s) => s.businessCheck.ownershipPending === true);
  const [sheet, setSheet] = useState<SheetState>(null);

  const minEntries = keyPeopleMinEntries(config.business);
  // Roles whose email is mandatory (the ones actually sent a verification
  // link) — threaded into every validity read so the card, the sheet and the
  // Continue gate agree on what "complete" means.
  const emailRequiredFor = useMemo(() => keyPeopleRequireEmail(config.business), [config.business]);
  // Owners must give a stake unless the workflow turns that off.
  const stakeRequired = keyPeopleRequireOwnership(config.business);
  const validCount = rows.filter((r) => isKeyPersonRowValid(r, emailRequiredFor, stakeRequired)).length;
  const invalidRows = invalidKeyPersonRows(rows, emailRequiredFor, stakeRequired);
  // The same line the server draws: the workflow's own threshold, else the
  // register's default (NG files significant control from a lower bar).
  const threshold =
    config.business?.keyPeople?.ownershipThreshold ??
    defaultUboThreshold(registryCountry || config.business?.country);

  // Combined ownership above 100% is factually impossible — catch the typo
  // here rather than shipping it into the registry cross-check as a doomed
  // mismatch. Under 100% is fine (not every owner has to be listed).
  const pctOf = (row: KeyPersonEntry): number => {
    const n = Number(row.ownershipPct);
    return row.ownershipPct.trim() !== '' && Number.isFinite(n) ? n : 0;
  };
  const totalPct = rows.reduce((sum, row) => sum + pctOf(row), 0);
  const overAllocated = totalPct > 100;
  const fmtPct = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1));

  const canContinue = validCount >= minEntries && invalidRows.length === 0 && !overAllocated;
  const canAdd = rows.length < MAX_KEY_PEOPLE_ROWS;

  // New people default to the business's registry country (picked on the
  // details step) — most directors are local, and a foreign one just switches
  // theirs. Mirrors the web and Flutter SDKs.
  const defaultCountry = registryCountry ?? config.business?.country ?? '';
  // The register's officers, then the people the company documents name.
  const { fromDocuments, readingDocuments, merging, keptFromRemoved } = useKeyPeoplePrefill(rows, defaultCountry);
  // A full-step screen while the documents are read, so the wait is explained.
  const reading = useReadingScreen(readingDocuments || merging, fromDocuments);
  const sections = keyPeopleSectionList(config.business, threshold, t);

  const commit = (next: KeyPersonEntry[]): void => store.getState().setKeyPeople(next);
  const handleSave = (entry: KeyPersonEntry): void => {
    if (sheet?.mode === 'edit' && sheet.index != null) {
      commit(rows.map((row, i) => (i === sheet.index ? entry : row)));
    } else {
      commit([...rows, entry]);
    }
    setSheet(null);
  };
  const handleRemove = (): void => {
    if (sheet?.mode === 'edit' && sheet.index != null) {
      commit(rows.filter((_, i) => i !== sheet.index));
    }
    setSheet(null);
  };

  // Indexed access may be undefined under strict indexing — resolved once
  // here so the sheet only ever mounts with a real entry.
  const editEntry = sheet?.mode === 'edit' && sheet.index != null ? rows[sheet.index] : undefined;

  const handleContinue = (): void => {
    if (!canContinue) return;
    // Half-typed rows are dropped rather than submitted: an entry the user
    // abandoned is not a person they disclosed.
    commit(rows.filter((r) => isKeyPersonRowValid(r, emailRequiredFor, stakeRequired)));
    store.getState().nextStep();
  };

  // The dashed hint boxes and their copy mirror the web SDK's step 1:1.
  const hint =
    rows.length === 0 && minEntries === 0
      ? t('keyPeople.hints.skippable')
      : minEntries > 0 && validCount < minEntries
        ? t(MINIMUM_HINT_KEYS[minEntries === 1 ? 'one' : 'many'][validCount > 0 ? 'progress' : 'plain'], {
            count: minEntries,
            added: validCount,
          })
        : null;

  return (
    <View>
      {reading.show ? (
        <KeyPeopleReadingScreen found={reading.found} />
      ) : (
        <>
        {hint ? (
          <View
            style={{
              borderRadius: radius.sm,
              backgroundColor: colors.backgroundSecondary,
              padding: spacing.md,
              marginBottom: spacing.lg,
            }}
          >
            <DashedBorder color={colors.border} radius={radius.sm} strokeWidth={1} />
            <UiText variant="bodyMedium" color={colors.textSecondary}>
              {hint}
            </UiText>
          </View>
        ) : null}

        {readingDocuments || fromDocuments > 0 || keptFromRemoved > 0 ? (
          <KeyPeopleDocumentsNote reading={readingDocuments} added={fromDocuments} kept={keptFromRemoved} />
        ) : null}

        <KeyPeopleSectionsList
          sections={sections}
          rows={rows}
          threshold={threshold}
          emailRequiredFor={emailRequiredFor}
          uboUnidentifiable={uboUnidentifiable}
          ownershipPending={ownershipPending}
          canAdd={canAdd}
          onRows={commit}
          onSheet={setSheet}
          onExemption={(next) => store.getState().setUboUnidentifiable(next)}
        />

        {!canAdd ? (
          <UiText
            variant="bodyMedium"
            color={colors.textMuted}
            style={{ textAlign: 'center', marginTop: spacing.lg }}
          >
            {t('keyPeople.limit', { count: MAX_KEY_PEOPLE_ROWS })}
          </UiText>
        ) : null}

        {/* Total-ownership summary at the DECISION point — the disabled
            Continue button always explains itself, wherever the offending
            card is. */}
        {totalPct > 0 ? (
          <View
            style={{
              marginTop: spacing.lg,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderRadius: radius.sm,
              backgroundColor: overAllocated ? colors.errorBg : colors.backgroundSecondary,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm + 4,
            }}
          >
            <UiText variant="bodyMedium" color={overAllocated ? colors.error : colors.textMuted}>
              {t('keyPeople.totals.label')}
            </UiText>
            <UiText
              variant="bodyMedium"
              color={overAllocated ? colors.error : colors.textDark}
              style={{ fontWeight: '700' }}
            >
              {t('keyPeople.totals.value', { pct: fmtPct(totalPct) })}
            </UiText>
          </View>
        ) : null}
        {overAllocated ? (
          <UiText variant="bodyMedium" color={colors.error} style={{ marginTop: spacing.xs }}>
            {t('keyPeople.totals.overError', { over: fmtPct(totalPct - 100) })}
          </UiText>
        ) : null}

        <View style={{ height: spacing.lg }} />
        <UiButton label={t('common.continue')} onPress={handleContinue} disabled={!canContinue} />

        {sheet && (sheet.mode === 'add' || editEntry) ? (
          <KeyPersonSheet
            emailRequiredFor={emailRequiredFor}
            mode={sheet.mode}
            section={sheet.section}
            corporateKyb={config.business?.keyPeople?.corporateKyb?.enabled === true}
            initial={
              editEntry ?? { ...emptyKeyPerson(SECTION_ROLE[sheet.section]), country: defaultCountry }
            }
            uboThreshold={threshold}
            otherPctTotal={editEntry ? totalPct - pctOf(editEntry) : totalPct}
            onSave={handleSave}
            onRemove={sheet.mode === 'edit' ? handleRemove : undefined}
            onClose={() => setSheet(null)}
          />
        ) : null}
        </>
      )}
    </View>
  );
}
