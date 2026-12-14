import { readFileSync } from 'fs';
import { join } from 'path';

import { BUSINESS_FIXED_TEXTS } from '../i18n/fixed/business';

// The state or region field explains itself: the info icon after its label
// shows, under the label, why a region is asked (there is no hover on a
// phone), and hides it again. Screen readers hear it as the icon's hint.
// The web SDK shows the same text as a tooltip (components/FieldInfoTip.tsx).

const source = readFileSync(join(__dirname, '..', 'screens', 'BusinessRegionField.tsx'), 'utf8');

describe('the region hint', () => {
  it('reads in English', () => {
    expect(BUSINESS_FIXED_TEXTS['business.search.regionHint']).toBe(
      'Companies here are registered by state or region, not nationally. Choose the one your company was registered in so we check the right register.',
    );
  });

  it('is reached from the info icon after the label', () => {
    expect(source).toContain("const hint = t('business.search.regionHint');");
    // The icon is a button that toggles the hint and announces it.
    expect(source).toMatch(
      /<Pressable[\s\S]*accessibilityRole="button"[\s\S]*accessibilityHint=\{hint\}[\s\S]*accessibilityState=\{\{ expanded: hintShown \}\}[\s\S]*onPress=\{\(\) => setHintShown\(\(shown\) => !shown\)\}[\s\S]*<Icon name="info" size=\{16\} color=\{colors\.textMuted\} \/>/,
    );
    expect(source).toMatch(/\{hintShown \? \(\s*<UiText variant="bodySmall" color=\{colors\.textMuted\}[\s\S]*\{hint\}/);
  });

  it('starts hidden, with its state kept before the early return', () => {
    expect(source).toContain('const [hintShown, setHintShown] = useState(false);');
    expect(source.indexOf('useState(false)')).toBeLessThan(source.indexOf('if (regions.length === 0) return null;'));
  });
});
