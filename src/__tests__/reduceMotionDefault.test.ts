import type { HookRunner } from './helpers/hookRunner';

// ─── useReduceMotion: motion until the OS says otherwise ────────────────────
//
// The code boxes did not animate on an iPhone (2026-12-13); this pins that the
// shared hook starts at "animate", turns reduced only on a true answer, and
// treats an unknown or failed answer as "animate".

const mockA11y = { answer: Promise.resolve<unknown>(false), listener: null as null | ((r: unknown) => void) };
jest.mock('react-native', () => ({
  AccessibilityInfo: {
    isReduceMotionEnabled: () => mockA11y.answer,
    addEventListener: (_: string, fn: (r: unknown) => void) => {
      mockA11y.listener = fn;
      return { remove: () => undefined };
    },
  },
  Animated: { Value: class {}, View: 'Animated.View' },
  View: 'View',
})
);
jest.mock('react', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHookRunner } = jest.requireActual('./helpers/hookRunner') as typeof import('./helpers/hookRunner');
  const runner = createHookRunner();
  return { ...(jest.requireActual('react') as object), __runner: runner, useRef: runner.useRef, useState: runner.useState, useEffect: runner.useEffect };
});

/* eslint-disable @typescript-eslint/no-require-imports */
const runner = (require('react') as { __runner: HookRunner }).__runner;
const { useReduceMotion } = require('../components/StaggerIn') as typeof import('../components/StaggerIn');
/* eslint-enable @typescript-eslint/no-require-imports */

const flush = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

beforeEach(() => runner.reset());

it('animates until the OS answers true', async () => {
  mockA11y.answer = Promise.resolve(true);
  expect(runner.render(() => useReduceMotion())).toBe(false);
  await flush();
  expect(runner.render(() => useReduceMotion())).toBe(true);
});

it.each([[undefined], [null], ['yes']])('reads an unknown answer (%p) as animate', async (answer) => {
  mockA11y.answer = Promise.resolve(answer);
  runner.render(() => useReduceMotion());
  await flush();
  expect(runner.render(() => useReduceMotion())).toBe(false);
});

it('reads a failed answer as animate, and follows a later change', async () => {
  mockA11y.answer = Promise.reject(new Error('no'));
  runner.render(() => useReduceMotion());
  await flush();
  expect(runner.render(() => useReduceMotion())).toBe(false);
  mockA11y.listener?.(true);
  expect(runner.render(() => useReduceMotion())).toBe(true);
});
