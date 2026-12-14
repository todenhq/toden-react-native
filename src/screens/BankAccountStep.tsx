import React, { useState } from 'react';
import { View } from 'react-native';

import { useFlowState, useVerificationConfig, useVerificationStore } from '../components/runtime';
import { UiAlert } from '../components/UiAlert';
import { UiButton } from '../components/UiButton';
import { UiSelect } from '../components/UiSelect';
import { FieldLabel } from '../components/UiField';
import { UiText } from '../components/Typography';
import { useTheme } from '../components/theme-provider';
import { CountrySummarySelect, type CountrySummaryCopy } from '../components/CountrySummarySelect';
import { BankLogo } from '../components/BankLogo';
import { radius, spacing } from '../config/theme';
import { isBusinessFlow } from '../config/business';
import {
  bankAccountStepFor, fieldsToAsk, isBankAccountCountry, startingBankCountry, validateBankAccount,
  type BankAccountCountry, type BankAccountFieldKey, type BankAccountValues,
} from '../config/bankAccount';
import { bankAccountCountryOf } from '../store/bank-account-submission';
import { useText } from '../i18n/useText';
import type { TextFn } from '../i18n/types';
import { BankAccountFieldInput } from './BankAccountFieldInput';
import { useBankList } from './useBankList';

// ---------------------------------------------------------------------------
// The bank account step: the person picks the account's country (starting on
// their ID's, or the business's registry's), their bank, and fills in what
// that country's banks check. The fields come from the server with the bank
// list (config/bankAccount.ts BankAccountField), so the screen hard-codes none:
// Nigeria asks the 10-digit NUBAN, South Africa also the account type and who
// holds the account. Nothing is checked here beyond what a person can fix;
// the server checks the account against the verified name at submit.
// ---------------------------------------------------------------------------

type Errors = Partial<Record<BankAccountFieldKey | 'bank', string>>;

// The country row's words: the web SDK's BankAccountStep, word for word.
function countryCopy(t: TextFn): CountrySummaryCopy {
  return {
    placeholder: t('bankAccount.country.placeholder'),
    change: t('bankAccount.country.change'),
    choose: t('bankAccount.country.choose'),
    search: t('bankAccount.country.search'),
    noMatches: t('bankAccount.country.noMatches'),
    selected: t('bankAccount.country.selected'),
    yourLocation: t('bankAccount.country.yourLocation'),
  };
}

export function BankAccountStep(): React.ReactElement | null {
  const config = useVerificationConfig();
  const t = useText();
  const store = useVerificationStore();
  const business = isBusinessFlow(config);
  const step = bankAccountStepFor(config.bankAccount);
  const homeCountry = useFlowState(bankAccountCountryOf);
  const idType = useFlowState((s) => s.selectedIdType);
  const slots = useFlowState((s) => s.multiIdSlots);
  const saved = useFlowState((s) => s.bankAccount);
  const isSandbox = useFlowState((s) => s.serverConfig.environment) === 'SANDBOX';
  const { colors } = useTheme();
  const [country, setCountry] = useState<BankAccountCountry | null>(
    saved?.country ?? (step ? startingBankCountry(step.countries, homeCountry) : null),
  );
  const { banks, fields: served, failed, retry } = useBankList(country, business ? 'business' : 'person');
  const [bankCode, setBankCode] = useState(saved?.bankCode ?? '');
  const [values, setValues] = useState<BankAccountValues>(saved?.values ?? {});
  const [errors, setErrors] = useState<Errors>({});

  if (!step || !country) return null;
  const fields = fieldsToAsk(served, { country: homeCountry, idType, slots, business });

  /** Another country: its own banks and fields, so what was entered for the last one goes. */
  const pickCountry = (code: string): void => {
    if (code === country || !isBankAccountCountry(code)) return;
    setCountry(code);
    setBankCode('');
    setValues({});
    setErrors({});
  };

  const setValue = (key: BankAccountFieldKey, value: string): void => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  // Checked as they type, as the ID number is: a field with something in it
  // shows its problem at once, so 16 digits for a 10-digit account is said
  // before Continue rather than after it (2026-12-01).
  const liveErrors = validateBankAccount(fields, { bankCode, values }, t);
  const fieldError = (key: string): string | undefined =>
    (errors as Record<string, string | undefined>)[key] ??
    (values[key as keyof typeof values] ? (liveErrors as Record<string, string | undefined>)[key] : undefined);
  const ready = fields.length > 0 && Object.keys(liveErrors).length === 0;

  const handleContinue = (): void => {
    const found = validateBankAccount(fields, { bankCode, values }, t);
    setErrors(found);
    if (Object.keys(found).length > 0 || fields.length === 0) return;
    const asked = Object.fromEntries(fields.map((f) => [f.key, values[f.key] ?? ''])) as BankAccountValues;
    const bankName = banks?.find((b) => b.code === bankCode)?.name ?? '';
    store.getState().setBankAccount({ country, bankCode, bankName, values: asked });
    store.getState().nextStep();
  };

  const handleSkip = (): void => {
    store.getState().setBankAccount(null);
    store.getState().nextStep();
  };

  return (
    <View>
      {/* The summary row the web SDK shows: the flag, the caption over the
          country and a Change pill (none when only one country is offered). */}
      <CountrySummarySelect
        countries={[...step.countries]}
        value={country}
        onPick={pickCountry}
        label={t('bankAccount.countryLabel')}
        copy={countryCopy(t)}
        // Lined up with the bank and account fields under it.
        horizontalPadding={spacing.md + 1}
      />

      {failed ? (
        <View style={{ marginTop: spacing.md }}>
          <UiAlert variant="error" title={t('bankAccount.error.loadTitle')} message={t('bankAccount.error.load')} />
          <View style={{ height: spacing.sm }} />
          <UiButton label={t('bankAccount.error.retry')} variant="outline" onPress={retry} />
        </View>
      ) : null}

      <View style={{ height: spacing.md }} />
      <FieldLabel label={t('bankAccount.bankLabel')} required />
      <UiSelect
        value={bankCode || undefined}
        hint={t(banks === null ? 'bankAccount.bank.loading' : 'bankAccount.bank.placeholder')}
        sheetTitle={t('bankAccount.bankSheetTitle')}
        searchable
        enabled={banks !== null && banks.length > 0}
        // Keyed by bank, so a logo that failed for one bank does not hide the next one's.
        options={(banks ?? []).map((b) => ({
          value: b.code,
          label: b.name,
          leading: <BankLogo key={b.code} logo={b.logo} color={b.logoColor} />,
          selectedLeading: <BankLogo key={b.code} logo={b.logo} color={b.logoColor} size={32} />,
        }))}
        onChange={(code) => {
          setBankCode(code);
          setErrors((prev) => ({ ...prev, bank: undefined }));
        }}
      />
      {errors.bank ? <UiText variant="bodySmall" style={{ marginTop: spacing.xs, color: colors.error }}>{errors.bank}</UiText> : null}

      {fields.map((field) => (
        <View key={field.key} style={{ marginTop: spacing.md }}>
          <BankAccountFieldInput
            field={field}
            value={values[field.key] ?? ''}
            error={fieldError(field.key)}
            onChange={(value) => setValue(field.key, value)}
          />
        </View>
      ))}

      <UiText variant="bodySmall" style={{ marginTop: spacing.md, color: colors.textMuted }}>
        {t(business ? 'bankAccount.note.business' : 'bankAccount.note')}
      </UiText>

      {isSandbox ? (
        // A quiet note, as on the web: a hint for testers, not an alert.
        <View style={{ marginTop: spacing.md, borderRadius: radius.md, backgroundColor: colors.backgroundSecondary, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
          <UiText variant="bodySmall" style={{ color: colors.textMuted }}>{t('bankAccount.sandbox')}</UiText>
        </View>
      ) : null}

      <View style={{ height: spacing.lg }} />
      <UiButton label={t('common.continue')} onPress={handleContinue} disabled={!ready} />
      {!step.required ? (
        <>
          <View style={{ height: spacing.sm }} />
          <UiButton label={t('bankAccount.skip')} variant="ghost" onPress={handleSkip} />
        </>
      ) : null}
    </View>
  );
}
