import { collectNetwork } from '../services/device-intel/network';
import { setDeviceIntelNativeForTests } from '../services/device-intel/native';
import type { MyazaDeviceIntel, NetworkSignals } from '../specs/MyazaDeviceIntel.nitro';

// The phone's own report of its network (2026-12-21): a VPN on an iPhone came
// out in Switzerland on an address no public VPN list held.

/** A native module that reports `signals`, or throws when given an Error. */
const native = (signals: NetworkSignals | Error) =>
  ({
    networkSignals: () => {
      if (signals instanceof Error) throw signals;
      return signals;
    },
  }) as unknown as MyazaDeviceIntel;

afterEach(() => setDeviceIntelNativeForTests(null));

describe("the phone's own report of its network", () => {
  it('reads a VPN that is up, and the SIM and mobile network countries in upper case', () => {
    setDeviceIntelNativeForTests(native({ vpn: 'active', simCountry: 'ng', carrierCountry: 'NG', regionCountry: '' }));
    expect(collectNetwork()).toEqual({ vpnActive: true, simCountry: 'NG', carrierCountry: 'NG' });
  });

  it('says no VPN only when the phone could tell, and drops anything that is not a country', () => {
    setDeviceIntelNativeForTests(native({ vpn: 'inactive', simCountry: '', carrierCountry: 'xyz', regionCountry: '001' }));
    expect(collectNetwork()).toEqual({ vpnActive: false });
    setDeviceIntelNativeForTests(native({ vpn: 'unknown', simCountry: '', carrierCountry: '', regionCountry: '' }));
    expect(collectNetwork()).toBeUndefined();
  });

  it("reads the iPhone's Region setting, which iOS keeps apart from the language (2026-12-21)", () => {
    setDeviceIntelNativeForTests(native({ vpn: 'active', simCountry: '', carrierCountry: '', regionCountry: 'ng' }));
    expect(collectNetwork()).toEqual({ vpnActive: true, regionCountry: 'NG' });
  });

  it('is missing, never an error, when the native module fails', () => {
    setDeviceIntelNativeForTests(native(new Error('gone')));
    expect(collectNetwork()).toBeUndefined();
  });
});
