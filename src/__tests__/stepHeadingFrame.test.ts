import React from 'react';
import {
  engineHeadingOn,
  setEngineHeading,
  stepHeadingFrame,
  stepHeadingRef,
  subscribeEngineHeading,
} from '../lib/step-heading';

// ─── The step title is a header-role node only in engine mode (round 6, decision 1) ─
//
// QA5-01, A11Y5-03, A11Y5-04: round 5 wrapped every step's title in a
// header-role view. With the engine off that changed 4.5.0's screen-reader
// tree on every step. Now only the contact step in engine mode asks for it.

jest.mock('react-native', () => ({ View: 'View' })
);
jest.mock('react', () => ({ ...(jest.requireActual('react') as object), useSyncExternalStore: (_sub: unknown, get: () => unknown) => get() }));
jest.mock('../components/runtime', () => ({ useTheme: () => ({ colors: { textSecondary: '#666' } }) }));
jest.mock('../components/Typography', () => ({ UiText: 'UiText' }));
jest.mock('../components/GlassIconButton', () => ({ GlassIconButton: 'GlassIconButton' }));
jest.mock('../components/CountryFlag', () => ({ CountryFlag: 'CountryFlag' }));
jest.mock('../i18n/useText', () => ({ useText: () => (key: string) => key }));

/* eslint-disable @typescript-eslint/no-require-imports */
const { StepHeader } = require('../components/StepHeader') as typeof import('../components/StepHeader');
/* eslint-enable @typescript-eslint/no-require-imports */

type Node = { type?: unknown; props?: Record<string, unknown> };
const find = (node: unknown, test: (n: Node) => boolean): Node[] => {
  if (Array.isArray(node)) return node.flatMap((n) => find(n, test));
  if (!node || typeof node !== 'object') return [];
  const n = node as Node;
  return [...(test(n) ? [n] : []), ...find(n.props?.children, test)];
};
const headers = (tree: unknown) => find(tree, (n) => n.props?.accessibilityRole === 'header');
const title = (tree: unknown) => find(tree, (n) => n.type === 'UiText' && n.props?.variant === 'heading2')[0]!;

describe('stepHeadingFrame', () => {
  it('is the header wrapper props, carrying the registering ref, in engine mode', () => {
    expect(stepHeadingFrame(true)).toEqual({ ref: stepHeadingRef, accessible: true, accessibilityRole: 'header' });
  });

  it('is nothing otherwise', () => {
    expect(stepHeadingFrame(false)).toBeNull();
  });
});

describe('the engine heading switch', () => {
  afterEach(() => setEngineHeading(false));

  it('tells subscribers once for each change, and not again for the same value', () => {
    const heard = jest.fn();
    const off = subscribeEngineHeading(heard);
    setEngineHeading(true);
    setEngineHeading(true);
    expect(engineHeadingOn()).toBe(true);
    setEngineHeading(false);
    off();
    setEngineHeading(true);
    expect(heard).toHaveBeenCalledTimes(2);
  });
});

describe('StepHeader', () => {
  afterEach(() => setEngineHeading(false));

  it('with the engine off draws the title as 4.5.0 did: a plain Text, flexShrink 1, no header role', () => {
    const tree = StepHeader({ title: 'Capture your passport' });
    expect(headers(tree)).toHaveLength(0);
    expect(title(tree).props).toMatchObject({ numberOfLines: 2, style: { flexShrink: 1 } });
  });

  it('in engine mode wraps the title in one header-role view carrying the ref', () => {
    setEngineHeading(true);
    const tree = StepHeader({ title: 'Verify your phone' });
    const [wrapper] = headers(tree);
    expect(headers(tree)).toHaveLength(1);
    expect(wrapper!.props).toMatchObject({ accessible: true, accessibilityRole: 'header', ref: stepHeadingRef, style: { flexShrink: 1 } });
    expect(title(tree).props!.style).toBeUndefined();
  });

  it('is still the same element type for React', () => {
    expect(React.isValidElement(StepHeader({ title: 'x' }))).toBe(true);
  });
});
