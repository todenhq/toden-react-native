// ─── The step's pinned footer ─────────────────────────────────────────────────
//
// What a step pins between its scrolling body and "Protected by"
// (components/StepFooter.tsx). The step body is a ScrollView, so anything at
// the end of it is under the fold on a phone: "Use a sample document" sat
// below the ready primer's button and testers had to scroll to find it (user,
// 2026-12-12). A step hands its footer here and the sheet draws it outside the
// scroll view, as Flutter does and as the web SDK's footer slot does.
//
// A tiny external store rather than state in the sheet: the step re-renders
// often, and each render hands over a fresh element. Kept in sheet state, that
// would re-render the sheet, which re-renders the step, which hands over a new
// element again. Here only the outlet subscribes, so a new footer re-renders
// the outlet alone.

export interface StepFooterEntry {
  /** One per StepFooter instance, so each keeps its own state in the outlet. */
  id: number;
  node: unknown;
}

export interface StepFooterStore {
  /** Puts or replaces the footer of one StepFooter. */
  set(id: number, node: unknown): void;
  /** Drops it, when its step (or the branch that drew it) goes. */
  remove(id: number): void;
  /** The footers on screen, oldest first. Stable between changes. */
  entries(): readonly StepFooterEntry[];
  subscribe(listener: () => void): () => void;
}

export function createStepFooterStore(): StepFooterStore {
  let entries: readonly StepFooterEntry[] = [];
  const listeners = new Set<() => void>();
  const emit = (): void => listeners.forEach((listener) => listener());
  return {
    set(id, node) {
      const at = entries.findIndex((entry) => entry.id === id);
      if (at >= 0 && entries[at]!.node === node) return;
      entries = at < 0 ? [...entries, { id, node }] : entries.map((entry) => (entry.id === id ? { id, node } : entry));
      emit();
    },
    remove(id) {
      if (!entries.some((entry) => entry.id === id)) return;
      entries = entries.filter((entry) => entry.id !== id);
      emit();
    },
    entries: () => entries,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

let lastId = 0;

/** A fresh id for one StepFooter instance. */
export function nextStepFooterId(): number {
  lastId += 1;
  return lastId;
}
