import { stepHeadingRef, currentStepHeading } from '../lib/step-heading';

// The sheet's title registers itself so the focus hand-off can fall back to
// it (round 5, F6). A ref callback may return its cleanup (React 19).

describe('the step heading registry', () => {
  const a = { name: 'a' } as never;
  const b = { name: 'b' } as never;

  afterEach(() => stepHeadingRef(null));

  it('holds the mounted heading and forgets it on cleanup', () => {
    const cleanup = stepHeadingRef(a);
    expect(currentStepHeading()).toBe(a);
    cleanup();
    expect(currentStepHeading()).toBeNull();
  });

  it('a later heading wins, and the earlier one cleaning up leaves it alone', () => {
    const first = stepHeadingRef(a);
    stepHeadingRef(b);
    first();
    expect(currentStepHeading()).toBe(b);
  });

  it('a null node clears it', () => {
    stepHeadingRef(a);
    stepHeadingRef(null);
    expect(currentStepHeading()).toBeNull();
  });
});
