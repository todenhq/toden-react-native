import { deviceIntelNative } from './native';

// ---------------------------------------------------------------------------
// `fingerprint.network` — what the phone itself says about its network (user
// request 2026-12-21): whether a VPN is up, on Android the SIM's country and
// the country of the mobile network it is registered on, and on iOS the country
// chosen in the Region setting. A VPN hides the
// address, not these. Client-reported and soft: the server reads them as clues
// (lib/device-intel/likely-location.ts in Core), never as proof.
//
// Beside `components`, never inside it: the server hashes that object.
// ---------------------------------------------------------------------------

export interface DeviceNetwork {
  /** Present only when the phone could tell. */
  vpnActive?: boolean;
  /** ISO-2. */
  simCountry?: string;
  /** ISO-2. */
  carrierCountry?: string;
  /** ISO-2: the country chosen in the iPhone's Region setting, which is apart from its language. */
  regionCountry?: string;
}

/** An ISO-2 country, upper case, or undefined. */
function iso2(value: string | undefined): string | undefined {
  const v = (value ?? '').trim().toUpperCase();
  return /^[A-Z]{2}$/.test(v) ? v : undefined;
}

/**
 * The phone's own report, normalised, or undefined when the native module is
 * missing, fails, or knew nothing. Never throws.
 */
export function collectNetwork(): DeviceNetwork | undefined {
  try {
    const raw = deviceIntelNative()?.networkSignals();
    if (!raw) return undefined;
    const out: DeviceNetwork = {};
    if (raw.vpn === 'active') out.vpnActive = true;
    if (raw.vpn === 'inactive') out.vpnActive = false;
    const sim = iso2(raw.simCountry);
    const carrier = iso2(raw.carrierCountry);
    if (sim) out.simCountry = sim;
    if (carrier) out.carrierCountry = carrier;
    const region = iso2(raw.regionCountry);
    if (region) out.regionCountry = region;
    return Object.keys(out).length > 0 ? out : undefined;
  } catch {
    return undefined;
  }
}
