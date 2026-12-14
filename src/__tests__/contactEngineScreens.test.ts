import { readFileSync } from 'fs';
import { resolve } from 'path';

// ─── The engine panel's accessibility contract (design M5 5.3, 5.4) ──────────
//
// jest here runs in node without a renderer, so these pins read the source,
// as other screen tests in this package do. What they guard is easy to lose
// in a later edit and silent on screen: the live regions, the static name of
// a waiting control (a per-second name is read out every second by TalkBack),
// the 44pt target, reduced motion and the announce-once rules. The announce
// rule itself is driven in contactEngineA11y.test.ts.

const read = (rel: string) => readFileSync(resolve(__dirname, '..', rel), 'utf8');

describe('delivery status line', () => {
  const src = read('screens/ContactDeliveryStatus.tsx');

  // The region, its 150 ms fill and its announcement key: contactEngineRegions.test.ts.
  it('keeps one line of height from the start (no layout shift)', () => {
    expect(src).toContain('minHeight: 20');
  });

  it('pairs an icon with the words, hides the icon from screen readers, and respects reduced motion', () => {
    expect(src).toContain('importantForAccessibility="no-hide-descendants"');
    expect(src).toContain('useReduceMotion()');
    expect(src).toMatch(/look\.icon === null && !reduceMotion \? \(\s*<Spinner/);
    expect(src).toContain("look.icon ?? 'timer'");
  });
});

describe('resend control', () => {
  const src = read('screens/ContactResendControl.tsx');

  // Its waiting name and its shape are rendered in contactEngineControls.test.ts.
  it('stays one focusable control and only acts when ready', () => {
    expect(src).toContain('onPress={ready ? onResend : undefined}');
    expect(src.match(/<Pressable/g)).toHaveLength(1);
  });

  it('is at least 44pt tall by hit area, with tabular figures', () => {
    expect(src).toContain('minHeight: 44');
    expect(src).toContain('hitSlop={8}');
    expect(src).toContain("fontVariant: ['tabular-nums']");
  });
});

describe('code panel and step', () => {
  it('announces errors assertively on the engine path only', () => {
    expect(read('screens/ContactEngineAlert.tsx')).toContain('<View accessibilityLiveRegion="assertive">');
    expect(read('screens/ContactCodeStep.tsx')).not.toContain('accessibilityLiveRegion');
  });

  // The field's remount key per code (and legacy's 4.5.0 key):
  // `codePanelKeys` in contactCodeFlow.test.ts. The waiting primary's name:
  // contactEngineLabels.test.ts. The switch link waiting, dimmed in engine
  // mode: contactEngineControls.test.ts (mutant R6). The ready text and the
  // notes, once each: contactEngineReadyNotes.test.ts.

  it('the field takes the key the step hands it', () => {
    expect(read('screens/ContactCodeStep.tsx')).toContain('key={fieldKey}');
  });
});
