import React, { createContext, useContext, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';

import { spacing } from '../config/theme';
import { nextStepFooterId, type StepFooterStore } from '../lib/stepFooter';

/**
 * The sheet's footer store. Null outside a VerificationSheet: a StepFooter
 * there draws its children where it stands.
 */
export const StepFooterContext = createContext<StepFooterStore | null>(null);

/**
 * Pins its children under the step's scrolling body, directly above
 * "Protected by", for as long as it is mounted (lib/stepFooter.ts). The
 * children are drawn by the sheet's StepFooterOutlet, so they never scroll
 * away: "Use a sample document", and the ready primer's button with it.
 */
export function StepFooter({ children }: { children: React.ReactNode }): React.ReactElement | null {
  const store = useContext(StepFooterContext);
  const [id] = useState(nextStepFooterId);
  // Every render: the children carry the step's latest handlers.
  useLayoutEffect(() => {
    store?.set(id, children);
  });
  useLayoutEffect(() => {
    if (!store) return undefined;
    return () => store.remove(id);
  }, [store, id]);
  return store ? null : <>{children}</>;
}

/**
 * Where the sheet draws the pinned footers: a sibling of the step's
 * ScrollView, between it and PoweredBy, so nothing in it ever lies over the
 * step's content and the content scrolls clear of it. Draws nothing when no
 * step has pinned anything.
 */
export function StepFooterOutlet({ store }: { store: StepFooterStore }): React.ReactElement | null {
  const entries = useSyncExternalStore(store.subscribe, store.entries, store.entries);
  if (entries.length === 0) return null;
  return (
    <View style={{ paddingHorizontal: spacing.md }}>
      {entries.map((entry) => (
        <React.Fragment key={entry.id}>{entry.node as React.ReactNode}</React.Fragment>
      ))}
    </View>
  );
}
