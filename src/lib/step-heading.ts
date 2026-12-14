// ─── The step heading, as a focus target ─────────────────────────────────────
//
// The sheet's title lives outside the steps, so a step cannot hold a ref to
// it. The title (components/StepHeader.tsx) registers its view here as a ref
// callback; the contact step's focus hand-off falls back to it when the
// primary cannot take focus (round 5, M5R4-A11Y-F6; web's M5R2-07). One sheet
// shows one heading at a time. Plain code, no React.
//
// Only the contact step in engine mode asks for it (round 6, decision 1): it
// turns the title into a header-role node through `setEngineHeading`, and
// `stepHeadingFrame` is what the title then wears. Every other step, and the
// contact step with the engine off, draws its title exactly as 4.5.0 did, so
// the flag-off screen-reader tree is unchanged.

import type { View } from 'react-native';

let heading: View | null = null;

/** A ref callback: registers the node, and returns its cleanup (React 19). */
export function stepHeadingRef(node: View | null): () => void {
  heading = node;
  return () => {
    if (heading === node) heading = null;
  };
}

/** The heading on screen, or null. */
export const currentStepHeading = (): View | null => heading;

let engineHeading = false;
const listeners = new Set<() => void>();

/** The contact step in engine mode turns the header wrapper on; leaving turns it off. */
export function setEngineHeading(on: boolean): void {
  if (on === engineHeading) return;
  engineHeading = on;
  listeners.forEach((listener) => listener());
}

export const engineHeadingOn = (): boolean => engineHeading;

export function subscribeEngineHeading(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** What the title's wrapper wears in engine mode, or null for the plain 4.5.0 title. */
export function stepHeadingFrame(on: boolean) {
  return on ? ({ ref: stepHeadingRef, accessible: true, accessibilityRole: 'header' } as const) : null;
}
