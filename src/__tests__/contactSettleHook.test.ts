// ─── useFilledAfterSettle, render by render (M5R2-09) ────────────────────────
//
// jest runs in node with no renderer, so `react` is replaced by a minimal hook
// runner (state, refs, effects with deps and cleanups). It checks what the
// hook itself returns: empty on mount, filled 150 ms later, and empty again in
// the very render that carries a new key (a new code), never one render late.

type Effect = { deps: unknown[] | undefined; cleanup?: (() => void) | void };
const mockHooks = { slots: [] as unknown[], index: 0, effects: [] as Effect[], queued: [] as (() => void)[] };

jest.mock('react', () => {
  const slot = <T>(init: () => T): { i: number; value: T } => {
    const i = mockHooks.index++;
    if (!(i in mockHooks.slots)) mockHooks.slots[i] = init();
    return { i, value: mockHooks.slots[i] as T };
  };
  return {
    useState: <T>(init: T) => {
      const { i, value } = slot(() => init);
      return [value, (next: T) => (mockHooks.slots[i] = next)];
    },
    useRef: <T>(init: T) => slot(() => ({ current: init })).value,
    useEffect: (fn: () => (() => void) | void, deps?: unknown[]) => {
      const { i, value } = slot<Effect>(() => ({ deps: undefined }));
      const changed = !value.deps || !deps || deps.some((d, k) => !Object.is(d, value.deps![k]));
      if (!changed) return;
      mockHooks.queued.push(() => {
        if (typeof value.cleanup === 'function') value.cleanup();
        mockHooks.slots[i] = { deps, cleanup: fn() };
      });
    },
  };
});
jest.mock('react-native', () => ({ AccessibilityInfo: { announceForAccessibility: jest.fn() }, Platform: { OS: 'ios' } }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { useFilledAfterSettle, STATUS_REGION_SETTLE_MS } = require('../screens/contactAnnounce') as typeof import('../screens/contactAnnounce');

/** One render: the hook's value as React would paint it, then its effects commit. */
const render = (key: unknown): boolean => {
  mockHooks.index = 0;
  const filled = useFilledAfterSettle(key);
  mockHooks.queued.splice(0).forEach((commit) => commit());
  return filled;
};

beforeEach(() => {
  jest.useFakeTimers();
  mockHooks.slots = [];
  mockHooks.queued = [];
});
afterEach(() => jest.useRealTimers());

describe('useFilledAfterSettle', () => {
  it('mounts empty and is filled after 150 ms', () => {
    expect(render(1)).toBe(false);
    jest.advanceTimersByTime(STATUS_REGION_SETTLE_MS - 1);
    expect(render(1)).toBe(false);
    jest.advanceTimersByTime(1);
    expect(render(1)).toBe(true);
  });

  it('is empty in the very render that carries a new code, then refilled', () => {
    render(1);
    jest.advanceTimersByTime(STATUS_REGION_SETTLE_MS);
    expect(render(1)).toBe(true);
    expect(render(2)).toBe(false); // not one render late
    jest.advanceTimersByTime(STATUS_REGION_SETTLE_MS - 1);
    expect(render(2)).toBe(false);
    jest.advanceTimersByTime(1);
    expect(render(2)).toBe(true);
  });
});
