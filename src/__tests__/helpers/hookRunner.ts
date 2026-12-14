// ─── A minimal hook runner for node jest (no renderer installed) ─────────────
//
// Enough of React's hook contract to run one custom hook as a component
// would: state, reducer and ref slots kept by call order, and effects run
// after each render when their deps changed (cleanup first), as React does
// after a commit. A suite mocks `react` with `hookRunnerReact(runner)` and
// then calls `runner.render(() => useSomething(args))` once per commit.
// Not a renderer: no children, no batching, no strict-mode double runs.

type Effect = { deps: readonly unknown[] | undefined; cleanup: void | (() => void) };

export interface HookRunner {
  render<T>(hook: () => T): T;
  /** True when a state setter ran since the last render. */
  dirty(): boolean;
  unmount(): void;
  /** Forgets every slot: the next render is a fresh mount. */
  reset(): void;
}

export interface HookApi {
  useRef<T>(initial: T): { current: T };
  useState<T>(initial: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void];
  useReducer<S, A>(reducer: (state: S, action: A) => S, initial: S): [S, (action: A) => void];
  useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void;
}

export function createHookRunner(): HookRunner & HookApi {
  const slots: unknown[] = [];
  let index = 0;
  let changed = false;
  let queued: Array<() => void> = [];

  const slot = <T>(make: () => T): T => {
    const k = index++;
    if (!(k in slots)) slots[k] = make();
    return slots[k] as T;
  };

  return {
    useRef: <T>(initial: T) => slot(() => ({ current: initial })),
    useState<T>(initial: T | (() => T)) {
      const box = slot(() => ({ value: typeof initial === 'function' ? (initial as () => T)() : initial }));
      const set = (next: T | ((prev: T) => T)) => {
        box.value = typeof next === 'function' ? (next as (prev: T) => T)(box.value) : next;
        changed = true;
      };
      return [box.value, set];
    },
    useReducer<S, A>(reducer: (state: S, action: A) => S, initial: S) {
      const box = slot(() => ({ value: initial }));
      return [box.value, (action: A) => ((box.value = reducer(box.value, action)), (changed = true))];
    },
    useEffect(effect, deps) {
      const k = index++;
      const prev = slots[k] as Effect | undefined;
      const same = prev && deps && prev.deps && deps.length === prev.deps.length && deps.every((d, j) => Object.is(d, prev.deps![j]));
      if (same) return;
      queued.push(() => {
        if (prev && typeof prev.cleanup === 'function') prev.cleanup();
        slots[k] = { deps, cleanup: effect() };
      });
    },
    render(hook) {
      index = 0;
      changed = false;
      const out = hook();
      const run = queued;
      queued = [];
      for (const effect of run) effect();
      return out;
    },
    dirty: () => changed,
    reset() {
      slots.length = 0;
      queued = [];
      index = 0;
    },
    unmount() {
      for (const s of slots) {
        const e = s as Effect | undefined;
        if (e && typeof e === 'object' && 'cleanup' in e && typeof e.cleanup === 'function') e.cleanup();
      }
    },
  };
}
