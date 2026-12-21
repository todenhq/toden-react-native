// A session declined before it submits still has a device report: the session
// start carries the quick fingerprint (Core session-decline/report.ts).

import { sessionStartFingerprint } from '../services/device-intel/session-start';

describe('the session start fingerprint', () => {
  const fingerprint = { deviceId: 'idfv_1', components: { timezone: 'Africa/Lagos', model: 'iPhone 15' } };

  it('collects the quick parts only: no integrity heuristics, no attestation', async () => {
    const collect = jest.fn(async () => fingerprint);
    expect(await sessionStartFingerprint({ deviceIntelligence: undefined } as never, collect as never)).toEqual(fingerprint);
    expect(collect).toHaveBeenCalledWith({ integrity: false });
  });

  it('collects nothing when Device Intelligence is off', async () => {
    const collect = jest.fn(async () => fingerprint);
    expect(await sessionStartFingerprint({ deviceIntelligence: false } as never, collect as never)).toBeUndefined();
    expect(collect).not.toHaveBeenCalled();
  });

  it('never fails the session start when the fingerprint cannot be read', async () => {
    const collect = jest.fn(async () => { throw new Error('no expo-device'); });
    expect(await sessionStartFingerprint({} as never, collect as never)).toBeUndefined();
  });
});
