import { useEffect, useRef, useState } from 'react';

import { useVerificationStore } from '../components/runtime';
import type { Bank, BankAccountField } from '../config/bankAccount';
import { useText } from '../i18n/useText';

// The banks of a country and the fields its banks check (GET
// /bank-account/banks), for the bank account step.

export interface BankList {
  /** Null while loading; empty when the list could not be read. */
  banks: Bank[] | null;
  /** The fields to draw, in order; empty until the list has loaded. */
  fields: BankAccountField[];
  failed: boolean;
  retry: () => void;
}

/** The banks and fields for a country and holder, reloaded when either changes. */
export function useBankList(country: string | null, holder: 'person' | 'business'): BankList {
  const store = useVerificationStore();
  // Read through a ref: a change of wording is no reason to reload the list.
  const text = useText();
  const t = useRef(text);
  t.current = text;
  const [banks, setBanks] = useState<Bank[] | null>(null);
  const [fields, setFields] = useState<BankAccountField[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setBanks(null);
    setFields([]);
    setFailed(false);
    if (!country) return undefined;
    store
      .getState()
      .api.bankAccountBanks(country, holder)
      .then((r) => {
        if (cancelled) return;
        setBanks(r.banks ?? []);
        // A server older than the served fields still needs the account number.
        setFields(
          r.fields?.length
            ? r.fields
            : [{ key: 'accountNumber', label: t.current('bankAccount.field.accountNumber'), kind: 'digits' }],
        );
      })
      .catch(() => {
        if (cancelled) return;
        setBanks([]);
        setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [country, holder, store, attempt]);
  return { banks, fields, failed, retry: () => setAttempt((n) => n + 1) };
}
