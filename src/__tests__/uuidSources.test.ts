import { uuid, uuidFrom } from '../utils/uuid';

// ─── Where a request id's randomness comes from (round 5 decision 6, SEC5-04) ─
//
// ExpoCrypto first, then `globalThis.crypto.getRandomValues`, and Math.random
// only when neither exists. The id is an idempotency key, not a secret.

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const bytes = (fill: number) => (array: Uint8Array) => (array.fill(fill), array);

describe('uuidFrom', () => {
  it('uses ExpoCrypto when it is there, and reads nothing else', () => {
    const getRandomValues = jest.fn(bytes(1));
    const random = jest.fn(() => 0.5);
    expect(uuidFrom({ expo: () => 'expo-id', getRandomValues, random })).toBe('expo-id');
    expect(getRandomValues).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
  });

  it('uses getRandomValues when ExpoCrypto is absent, and never Math.random', () => {
    const random = jest.fn(() => 0.5);
    const id = uuidFrom({ expo: null, getRandomValues: bytes(0xab), random });
    expect(id).toMatch(V4);
    expect(id).toBe('abababab-abab-4bab-abab-abababababab');
    expect(random).not.toHaveBeenCalled();
  });

  it('falls through to getRandomValues when ExpoCrypto throws or returns nothing usable', () => {
    const getRandomValues = bytes(0x11);
    const throwing = () => {
      throw new Error('native module missing');
    };
    expect(uuidFrom({ expo: throwing, getRandomValues, random: () => 0.5 })).toMatch(V4);
    expect(uuidFrom({ expo: () => '', getRandomValues, random: () => 0.5 })).toBe('11111111-1111-4111-9111-111111111111');
  });

  it('uses Math.random only when neither exists, and still makes a v4 id', () => {
    const random = jest.fn(() => 0.25);
    expect(uuidFrom({ expo: null, getRandomValues: null, random })).toMatch(V4);
    expect(random).toHaveBeenCalled();
  });

  it('falls back to Math.random when getRandomValues throws', () => {
    const throwing = () => {
      throw new Error('no entropy');
    };
    expect(uuidFrom({ expo: null, getRandomValues: throwing, random: () => 0.75 })).toMatch(V4);
  });
});

describe('uuid() on this runtime', () => {
  it('reads globalThis.crypto.getRandomValues when ExpoCrypto is not there', () => {
    const had = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    Object.defineProperty(globalThis, 'crypto', { value: { getRandomValues: bytes(0xcd) }, configurable: true });
    try {
      expect(uuid()).toBe('cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd');
    } finally {
      if (had) Object.defineProperty(globalThis, 'crypto', had);
      else delete (globalThis as { crypto?: unknown }).crypto;
    }
  });
});
