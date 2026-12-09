// Whether a flow runs presence verification: the address step is ON and its
// presence monitoring is on. Not the presence flag alone (user report
// 2026-12-07): switching the address step off in the builder keeps its
// settings for later (`enabled: false`, presence and all), and a flow with no
// address step asked for "allow location all the time" at the end. Core prices
// presence by the same two flags (kyc-core workflows/pricing-estimate-presence.ts)
// and starts a watch only on an address that was pinned.
// Mirrors the Flutter SDK's AddressCollectionConfig.presenceEnabled.

/** PURE. True only when the address step is on and its presence is on. */
export function presenceOn(
  address: { enabled?: boolean; presence?: { enabled?: boolean } | null } | null | undefined,
): boolean {
  return address?.enabled === true && address.presence?.enabled === true;
}
