import { useMemo } from 'react';

import { availableIdTypes } from '../lib/available-id-types';
import type { MultiIdPlan } from '../lib/multi-id';
import type { IdTypeDefinition, SupportedCountry } from '../types/config';
import { useFlowState, useVerificationConfig } from '../components/runtime';

// ---------------------------------------------------------------------------
// The IDs the ID-type step lists for `country`, after every narrowing: the
// workflow's per-country list, retired and unchosen types, Document
// Intelligence off, and a multi-ID run's safe picks. Split from IdTypeStep
// (200-line rule).
// ---------------------------------------------------------------------------

export function useIdTypeOptions(country: SupportedCountry, plan: MultiIdPlan | null): IdTypeDefinition[] {
  const config = useVerificationConfig();
  const serverConfig = useFlowState((s) => s.serverConfig);

  // One rule with the capture check's country switch (lib/available-id-types.ts).
  const available = useMemo<IdTypeDefinition[]>(
    () => availableIdTypes(country, config, serverConfig),
    [country, config, serverConfig],
  );

  // Document Intelligence off ⇒ number-only IDs only (there is no document
  // capture step), so drop every document-scanned ID from the picker. This is
  // what makes the disabled step actually disappear from the live flow rather
  // than still offering passports and licences that then have nowhere to be
  // captured. Mirrors the web SDK's IdTypeStep.
  const visible = useMemo<IdTypeDefinition[]>(() => {
    const base =
      config.enableDocumentCapture === false
        ? available.filter((t) => !t.requiresDocumentCapture)
        : available;
    // Multi-ID: only the picks that are still free AND leave every later check
    // an option. An ID already used earlier in the run is simply not offered.
    return plan ? base.filter((t) => plan.safeOptions.includes(t.key)) : base;
  }, [available, config.enableDocumentCapture, plan]);

  return visible;
}
