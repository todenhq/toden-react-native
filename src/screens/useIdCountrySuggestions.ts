import { useMemo } from 'react';

import { useFlowState, useVerificationConfig } from '../components/runtime';
import { deviceLocaleTags } from '../lib/inferred-country';
import { idCountryPreselect, idCountrySuggestions, localeRegions, phoneCountry } from '../lib/id-country-suggestions';

// ---------------------------------------------------------------------------
// The countries suggested for the ID on this flow (lib/id-country-suggestions.ts),
// from what the flow already holds: the app's country, the phone the person
// verified or the app passed, the IP country and the device's region. Shared
// by the combined ID step and the country step so both suggest the same.
// ---------------------------------------------------------------------------

export function useIdCountrySuggestions(offered: readonly string[]): string[] {
  const config = useVerificationConfig();
  const geo = useFlowState((s) => s.serverConfig.geoCountry);
  const verifiedPhone = useFlowState((s) => s.contact.phoneNumber);
  const appPhone = config.userData?.phone;
  return useMemo(
    () =>
      idCountrySuggestions({
        offered,
        appCountry: config.appCountry,
        phoneCountries: [phoneCountry(verifiedPhone), phoneCountry(appPhone)],
        geoCountry: geo,
        localeRegions: localeRegions(deviceLocaleTags()),
        primaryCountry: primaryCountryOf(config),
      }),
    [offered, config.appCountry, config.countries, config.country, verifiedPhone, appPhone, geo],
  );
}

/**
 * The country the combined ID row opens on, or null to open empty: the app's
 * country, the person's phone country, else the workflow's primary country (lib/id-country-suggestions.ts
 * idCountryPreselect), never the IP or the device region alone.
 */
export function useIdCountryPreselect(offered: readonly string[]): string | null {
  const config = useVerificationConfig();
  const verifiedPhone = useFlowState((s) => s.contact.phoneNumber);
  const appPhone = config.userData?.phone;
  return useMemo(
    () =>
      idCountryPreselect({
        offered,
        appCountry: config.appCountry,
        phoneCountries: [phoneCountry(verifiedPhone), phoneCountry(appPhone)],
        primaryCountry: primaryCountryOf(config),
      }),
    [offered, config.appCountry, config.countries, config.country, verifiedPhone, appPhone],
  );
}

/** The workflow's primary country: the first in its list (starred in the builder), else its own country. */
function primaryCountryOf(config: { countries?: ReadonlyArray<{ country: string }>; country?: string | null }): string | null {
  return config.countries?.[0]?.country ?? config.country ?? null;
}
