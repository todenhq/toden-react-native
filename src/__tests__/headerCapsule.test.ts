import { readFileSync } from 'fs';
import { join } from 'path';

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

// The header's language, theme and close buttons sit in one soft capsule on
// Android and iOS before 26, as on the Flutter and web SDKs; RN drew a bare row
// there (2026-12-08). iOS 26 keeps its Liquid Glass capsule.
describe('the header controls capsule without Liquid Glass', () => {
  const group = read('components/glass/GlassGroup.tsx');
  const sheet = read('components/VerificationSheet.tsx');
  const button = read('components/GlassIconButton.tsx');

  it('draws the Flutter capsule: a text-colour tint inside a border-colour hairline', () => {
    expect(group).toContain('borderColor: colors.border');
    expect(group).toContain('backgroundColor: `${colors.textDark}12`');
    expect(group).toContain('padding: 2');
    expect(group).toContain('SoftCapsuleContext.Provider');
  });

  it('sizes its buttons as the Flutter header buttons', () => {
    expect(group).toContain('{ width: 36, height: 32 }');
    expect(button).toContain('useInSoftCapsule() && plain');
  });

  it('puts even a single control in the capsule when there is no Liquid Glass', () => {
    expect(sheet).toContain('shown > 1 || (shown === 1 && !supportsLiquidGlass())');
  });
});
