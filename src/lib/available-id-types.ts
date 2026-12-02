import { ID_TYPES, resolveIdTypeDefinition } from '../config/idTypes';
import { isRetiredIdType } from './retired-id-types';
import { withoutNinBesideSlip } from './nin-slip';
import { offeredIdTypeRows } from './offered-id-types';
import type { ServerConfigState } from '../store/serverConfig';
import type { IdTypeDefinition, SupportedCountry, VerificationConfig } from '../types/config';

// ---------------------------------------------------------------------------
// The IDs a country offers on this flow, before the picker's own narrowing
// (Document Intelligence off, a multi-ID run's safe picks). Split out of
// screens/useIdTypeOptions.ts so the ID-type picker and the document capture
// check's "Switch to {country}" (lib/documentCaptureCheck documentCountrySwitch)
// answer "is this ID offered there?" with ONE rule: offering a switch the
// picker would not list would land the applicant on an ID the server refuses.
// ---------------------------------------------------------------------------

export function availableIdTypes(
  country: string,
  config: Pick<VerificationConfig, 'countries' | 'idTypes' | 'workflowId' | 'country'>,
  serverConfig: Pick<ServerConfigState, 'status' | 'idTypes'>,
): IdTypeDefinition[] {
  const code = country.toUpperCase() as SupportedCountry;
  // In a multi-region flow the PICKED country's own `idTypes` narrow the
  // list; otherwise the top-level prop applies. Absent or empty means every
  // granted type, which is the server's own "unset = all" semantic.
  const perCountry = (config.countries ?? []).find((e) => e.country.toUpperCase() === code)?.idTypes;
  const keys = (perCountry?.length ? perCountry : config.idTypes) as readonly string[] | undefined;
  const allowed = (key: string): boolean => !keys?.length || keys.includes(key);

  // Built from the SERVER rows, not the curated table. The curated table only
  // knows the five gov-DB countries; a Global-Documents flow offers ~240, and
  // filtering against the table rendered an empty list ("no ID types are
  // enabled") for every country outside it. The row carries the label and
  // capture shape, so an uncurated country renders correctly from it.
  // Never a retired type, and on a workflow mount never a chosen-only ID the
  // workflow does not list (lib/offered-id-types.ts).
  if (serverConfig.status === 'ready') {
    return offeredIdTypeRows(serverConfig.idTypes, config)
      .filter((row) => row.country === code && allowed(row.idType))
      .map((row) =>
        resolveIdTypeDefinition(code, row.idType, {
          label: row.label,
          requiresDocumentCapture: row.requiresDocumentCapture,
          scanSides: row.scanSides,
          supportsNfc: row.supportsNfc,
        }),
      );
  }
  if (serverConfig.status === 'loading') return [];
  // Config failed to load: fall back to the curated list. The server still
  // rejects anything actually disabled, so this is permissive, not unsafe.
  const table = ID_TYPES as Record<string, readonly IdTypeDefinition[] | undefined>;
  // A retired type (BVN Premium, now BVN's premium option) is never offered,
  // even from this local list.
  return withoutNinBesideSlip(
    code,
    (table[code] ?? []).filter((t) => allowed(t.key) && !isRetiredIdType(code, t.key)),
  );
}
