import { CLIENT_REQUEST_ID_PATTERN, isClientRequestId, newClientRequestId } from '../lib/contact-request-id';
import { describeInMonorepo, sharedVectors } from './helpers/monorepo';
import { EMPTY_VECTORS, VECTORS, type EngineVectors } from './helpers/contactEngineRows';

// ─── clientRequestId: Core's pattern, a fresh one per tap ────────────────────
//
// The reuse rule (same id only when Core gave no answer) is pinned by the
// vector rows R20, R21 and R23 to R23c, and end to end through the engine
// driver in contactEngineDriver.test.ts.

const { requestId } = sharedVectors<EngineVectors>(VECTORS, EMPTY_VECTORS);

describeInMonorepo('clientRequestId vectors', () => {
  it('uses the shared pattern', () => {
    expect(CLIENT_REQUEST_ID_PATTERN.source).toBe(requestId.pattern);
  });

  it.each(requestId.valid.length ? requestId.valid : ['placeholder-1'])('accepts %s', (id) => {
    expect(isClientRequestId(id)).toBe(true);
  });

  it.each(requestId.invalid.length ? requestId.invalid : ['bad'])('refuses %s', (id) => {
    expect(isClientRequestId(id)).toBe(false);
  });
});

describe('newClientRequestId', () => {
  it('mints valid, distinct ids', () => {
    const ids = Array.from({ length: 1000 }, () => newClientRequestId());
    expect(ids.every(isClientRequestId)).toBe(true);
    expect(new Set(ids).size).toBe(1000);
  });

  it('replaces a mint that ever fails the pattern', () => {
    const mints = ['not ok', 'abcd1234-ok'];
    expect(newClientRequestId(() => mints.shift() ?? 'x')).toBe('abcd1234-ok');
  });

  it('still answers a valid id when the mint keeps failing', () => {
    expect(isClientRequestId(newClientRequestId(() => 'bad id'))).toBe(true);
  });
});
