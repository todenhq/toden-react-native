import { useEffect, useRef, useState, type RefObject } from 'react';
import { AccessibilityInfo, type View } from 'react-native';

import { createResendFocusWatch, type ResendControlShape } from '../lib/contact-resend-focus';
import type { EngineView } from '../lib/contact-engine-view';
import { currentStepHeading } from '../lib/step-heading';
import { useEngineHeading } from './useEngineHeading';

// ---------------------------------------------------------------------------
// Focus hand-off when the resend control leaves the screen (M5R2-05).
//
// When the control stops being a button (resend hidden by a limit, a pause,
// a 404 or a 410, or the "Send a new code" primary taking its place), a
// screen-reader user on it would be dropped at the top of the sheet. React
// Native has no accessibility-focus event, so whether the button held focus
// cannot be read: the hand-off runs only after a tap the person made on the
// resend control or the primary, once its answer is on screen, and while a
// screen reader is on (review M5R3-A11Y-04; `createResendFocusWatch` holds
// the rule). A timer or a poll moves nothing. The code field takes focus as
// RN focuses it everywhere, by remounting it (the returned counter joins its
// key; it autofocuses, and the typed code is a prop, so nothing is lost);
// the primary takes it through `sendAccessibilityEvent(…, 'focus')`, and so
// does the step heading when the primary is disabled at that commit and may
// not take focus (round 5, F6; lib/step-heading.ts). Built, not device-checked.
// ---------------------------------------------------------------------------

export function useResendFocusHandoff(args: {
  /** Engine mode: the sheet's title becomes the heading this hand-off can fall back to. */
  engineMode: boolean;
  shape: ResendControlShape;
  busy: boolean;
  codeField: EngineView['codeField'];
  /** The primary can take focus now (not disabled, not busy). */
  primaryUsable: boolean;
  primary: RefObject<View | null>;
}): { fieldFocus: number; tapped: () => void } {
  const { engineMode, shape, busy, codeField, primaryUsable, primary } = args;
  useEngineHeading(engineMode);
  const [fieldFocus, setFieldFocus] = useState(0);
  const watch = useRef<ReturnType<typeof createResendFocusWatch> | null>(null);
  watch.current ??= createResendFocusWatch(shape);
  const rule = watch.current;

  useEffect(() => {
    const target = rule.commit(shape, busy, codeField, primaryUsable);
    // Not cancelled on cleanup: strict mode re-runs this effect, and the
    // second run sees no change, so the first run's hand-off must stand.
    if (target === null) return;
    void AccessibilityInfo.isScreenReaderEnabled().then((on) => {
      if (!on) return;
      if (target === 'code') return setFieldFocus((n) => n + 1);
      // The heading exists only in engine mode (round 6, decision 1); without it, the primary, as before.
      const node = target === 'heading' ? currentStepHeading() ?? primary.current : primary.current;
      if (node) AccessibilityInfo.sendAccessibilityEvent(node, 'focus');
    });
  }, [rule, shape, busy, codeField, primaryUsable, primary]);

  return { fieldFocus, tapped: rule.tapped };
}
