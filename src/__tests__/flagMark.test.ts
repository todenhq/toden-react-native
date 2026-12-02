import { readFileSync } from 'fs';
import { join } from 'path';

import { FLAG_RING_ALPHA, flagInsideRing, flagRingWidth } from '../lib/flagMark';

// The ringed flag (components/CountryFlag.tsx FlagMark) at every size it is
// drawn: the wrong-country sheet's buttons lead with a 24 mark, ring 2 wide
// (user review 2026-12-01), the same in the web and Flutter SDKs.

describe('the ringed flag', () => {
  it('rings a 24 button mark 2 wide around a 20 flag', () => {
    expect(flagRingWidth(24)).toBe(2);
    expect(flagInsideRing(24)).toBe(20);
  });

  it('keeps a ring 2 wide below 28, and the old widths from there up', () => {
    expect(flagRingWidth(27)).toBe(2);
    expect(flagRingWidth(28)).toBe(3);
    expect(flagRingWidth(32)).toBe(3);
    expect(flagRingWidth(36)).toBe(3);
    expect(flagRingWidth(44)).toBe(4);
    expect(flagRingWidth(72)).toBe(5);
    expect(flagInsideRing(36)).toBe(30);
    expect(flagInsideRing(72)).toBe(62);
  });

  it('runs the ring at 55%, and FlagMark draws through these sizes', () => {
    expect(FLAG_RING_ALPHA).toBe(0.55);
    const source = readFileSync(join(__dirname, '..', 'components', 'CountryFlag.tsx'), 'utf8');
    expect(source).toContain('const ringWidth = flagRingWidth(size);');
    expect(source).toContain('size={flagInsideRing(size)}');
    expect(source).toContain('withAlpha(accent ?? colors.primary, FLAG_RING_ALPHA, colors.background)');
  });
});
