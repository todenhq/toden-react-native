import React, { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import { useStore } from 'zustand';

import { createVerificationStore, effectiveCountry, type VerificationState, type VerificationStore } from '../store/verificationStore';
import type { ResolvedVerificationConfig, SupportedCountry } from '../types/config';
import type { ServerConfigState } from '../store/serverConfig';
import type { MountedWorkflow } from '../services/workflowGate';
import { preloadFlowVoice } from '../liveness/voicePreload';
import { UiThemeProvider } from './theme-provider';

// ---------------------------------------------------------------------------
// Runtime context — owns the per-instance zustand store. Mirrors the Flutter
// SDK's ProviderScope wiring.
//
// Theming moved to its own provider (theme-provider.tsx) because the two have
// different lifetimes: the trigger button and the workflow-resolution barrier
// need colours BEFORE there is a resolved config to build a store from. This
// one composes it, so a resolved workflow's appearance takes over from the
// props' appearance inside the flow.
// ---------------------------------------------------------------------------

interface RuntimeValue {
  store: VerificationStore;
  config: ResolvedVerificationConfig;
}

const RuntimeContext = createContext<RuntimeValue | null>(null);

function useRuntime(): RuntimeValue {
  const ctx = useContext(RuntimeContext);
  if (!ctx) {
    throw new Error('Toden components must be rendered inside <VerificationRuntimeProvider>.');
  }
  return ctx;
}

export function VerificationRuntimeProvider({
  config: mountConfig,
  serverConfig,
  workflow,
  children,
}: {
  config: ResolvedVerificationConfig;
  /** Preloaded from a resolved workflow — skips the flow's own `/config` call. */
  serverConfig?: ServerConfigState;
  /** The workflow version resolved, when the mount resolved one. */
  workflow?: MountedWorkflow;
  children: React.ReactNode;
}): React.ReactElement {
  // The store is created once per provider instance (per modal launch).
  const storeRef = useRef<VerificationStore | null>(null);
  if (storeRef.current === null) {
    storeRef.current = createVerificationStore(mountConfig, serverConfig, workflow);
  }
  const store = storeRef.current;

  // The config screens read is the STORE's, not the mount's: a session resumed
  // on another workflow version switches the store to its pinned config
  // (store/session.ts), and the screens, the theme and the store must all walk
  // that one flow. Reading it here keeps the store, its session and its
  // entries in place rather than remounting them.
  const config = useStore(store, (s) => s.config);

  // The pinned version may name another voice than the one prefetched at
  // mount (components/useWorkflowMount.ts), so its clips start downloading too.
  useEffect(() => {
    if (config !== mountConfig) preloadFlowVoice(config);
    // Only a switch of the store's config needs this; the mount's own config
    // was preloaded when it resolved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config]);

  const value = useMemo<RuntimeValue>(() => ({ store, config }), [store, config]);

  return (
    <RuntimeContext.Provider value={value}>
      <UiThemeProvider appearance={config.appearance}>{children}</UiThemeProvider>
    </RuntimeContext.Provider>
  );
}

/** Selects from the KYC store (re-renders only on selected-slice changes). */
export function useFlowState<T>(selector: (state: VerificationState) => T): T {
  return useStore(useRuntime().store, selector);
}

/** Returns the raw store (for actions / one-off reads). */
export function useVerificationStore(): VerificationStore {
  return useRuntime().store;
}

/**
 * The country this session is verifying against — the one picked on a
 * multi-region flow, else the config's.
 *
 * Screens must use THIS, never `config.country`: on a multi-region flow the
 * config carries only the primary, so reading it directly offers one country's
 * IDs and validates against another's.
 */
export function useEffectiveCountry(): SupportedCountry {
  return useFlowState(effectiveCountry);
}

/** The resolved SDK config (props + callbacks) for this launch. */
export function useVerificationConfig(): ResolvedVerificationConfig {
  return useRuntime().config;
}

/** The resolved config, or null outside the provider (for components that
 *  also render before a flow exists, like the text lookup). */
export function useOptionalVerificationConfig(): ResolvedVerificationConfig | null {
  return useContext(RuntimeContext)?.config ?? null;
}

export { UiThemeProvider, useTheme, type ThemeValue } from './theme-provider';
