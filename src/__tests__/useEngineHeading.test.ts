import type { HookRunner } from './helpers/hookRunner';
import { engineHeadingOn, setEngineHeading } from '../lib/step-heading';

// ─── The contact step asks for the header wrapper only in engine mode (round 6, decision 1) ─

jest.mock('react', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHookRunner } = jest.requireActual('./helpers/hookRunner') as typeof import('./helpers/hookRunner');
  const runner = createHookRunner();
  return { ...(jest.requireActual('react') as object), __runner: runner, useEffect: runner.useEffect };
});

/* eslint-disable @typescript-eslint/no-require-imports */
const runner = (require('react') as { __runner: HookRunner }).__runner;
const { useEngineHeading } = require('../screens/useEngineHeading') as typeof import('../screens/useEngineHeading');
/* eslint-enable @typescript-eslint/no-require-imports */

beforeEach(() => {
  runner.reset();
  setEngineHeading(false);
});

describe('useEngineHeading', () => {
  it('turns the heading wrapper on in engine mode and off when the step leaves', () => {
    runner.render(() => useEngineHeading(true));
    expect(engineHeadingOn()).toBe(true);
    runner.unmount();
    expect(engineHeadingOn()).toBe(false);
  });

  it('leaves it off with the engine off, and follows a change of mode', () => {
    runner.render(() => useEngineHeading(false));
    expect(engineHeadingOn()).toBe(false);
    runner.render(() => useEngineHeading(true));
    expect(engineHeadingOn()).toBe(true);
    runner.render(() => useEngineHeading(false));
    expect(engineHeadingOn()).toBe(false);
  });
});
