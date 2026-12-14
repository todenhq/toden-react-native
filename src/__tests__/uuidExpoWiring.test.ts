// ─── uuid() reads ExpoCrypto first when the build has it (round 6, QA5-04) ───
//
// `uuidFrom` pins the source order on injected sources. This runs the real
// `uuid()` with the native half reported present, so renaming the module or
// breaking its wiring is caught: ids would silently move to getRandomValues.

const mockPresent = jest.fn((_name: string) => true);
jest.mock('../lib/native-module-present', () => ({ nativeModulePresent: (name: string) => mockPresent(name) }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'expo-id' }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { uuid, generateRequestId } = require('../utils/uuid') as typeof import('../utils/uuid');

describe('uuid() with ExpoCrypto in the build', () => {
  afterEach(() => mockPresent.mockImplementation(() => true));

  it('asks for the ExpoCrypto native module by name and returns its id', () => {
    expect(uuid()).toBe('expo-id');
    expect(mockPresent).toHaveBeenCalledWith('ExpoCrypto');
  });

  it('request ids (the resend id and each verification) carry it', () => {
    expect(generateRequestId()).toBe('kyc_expo-id');
  });

  it('falls through to a random v4 when the native half is absent', () => {
    mockPresent.mockImplementation(() => false);
    expect(uuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(uuid()).not.toBe('expo-id');
  });
});
