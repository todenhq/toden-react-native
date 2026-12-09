import { useCallback, useEffect, useRef, useState } from 'react';

import { VerificationError } from '../types/verification';
import { applyAppCountry } from '../lib/app-country';
import type { VerificationConfig, ResolvedVerificationConfig } from '../types/config';
import type { ServerConfigState } from '../store/serverConfig';
import { requireCountry, resolveWorkflow, type MountedWorkflow } from '../services/workflowGate';
import { preloadFlowVoice } from '../liveness/voicePreload';
import { preloadFlowLanguage } from '../i18n/language-pack';

// ---------------------------------------------------------------------------
// Resolving a workflow, separated from anything that draws.
//
// This used to live inside the gate, which lived inside the modal — so opening
// the SDK presented a modal FIRST and resolved afterwards. That ordering is
// visible: the modal, its chrome and its loader all had to be painted before
// the workflow's appearance was known, so they came up in the default brand and
// then changed colour underneath the user. A flash of the wrong brand is worse
// than a moment of nothing, because it looks like someone else's product.
//
// Hoisting resolution out here lets the caller wait for a settled config and
// present a modal that is correctly branded on its first frame.
//
// It also PREFETCHES: resolution starts when the SDK mounts, not when the
// button is tapped, so by tap time the answer is usually already in hand. That
// matters — gating the modal without prefetching would just trade a wrong
// colour for a dead press, which reads as a broken button.
// ---------------------------------------------------------------------------

export interface ResolvedMount {
  config: ResolvedVerificationConfig;
  /** Preloaded server config when a workflow supplied one; else undefined. */
  serverConfig?: ServerConfigState;
  /** The workflow version resolved, so a session resumed on another version
   *  can switch to its own (services/pinnedWorkflow.ts); else undefined. */
  workflow?: MountedWorkflow;
}

export type MountState =
  | { status: 'resolving' }
  | { status: 'ready'; mount: ResolvedMount }
  | { status: 'error'; error: VerificationError };

export interface WorkflowMount {
  state: MountState;
  /** Re-run a failed resolution. */
  retry: () => void;
  /**
   * Re-fetch before opening, so a flow edited since the app started is picked
   * up.
   *
   * The prefetch below is a warm-up, NOT a cache: resolving once at mount and
   * reusing it meant an org could publish a change, reopen the SDK, and still
   * get the config fetched when the app launched — with nothing to indicate the
   * screen was stale. A workflow is edited far more often than an app is
   * relaunched, so freshness has to win over saving one request.
   */
  refresh: () => void;
}

/** Synchronous settle for a props-only mount — no network, no barrier. */
export function settleWithoutWorkflow(config: VerificationConfig): MountState {
  try {
    // A props-only flow that lists several countries: `lockCountry` narrows it to the app's own (lib/app-country.ts).
    return { status: 'ready', mount: { config: applyAppCountry(requireCountry(config), config.country) } };
  } catch (err) {
    return {
      status: 'error',
      error: err instanceof VerificationError ? err : new VerificationError('unknown', String(err)),
    };
  }
}

export function useWorkflowMount(config: VerificationConfig): WorkflowMount {
  // A props-only mount settles synchronously, so the common case never reports
  // `resolving` for even one frame and the modal opens with no added latency.
  const initial = useRef<MountState | null>(null);
  if (initial.current === null) {
    initial.current = config.workflowId ? { status: 'resolving' } : settleWithoutWorkflow(config);
  }
  const [state, setState] = useState<MountState>(initial.current);
  const [attempt, setAttempt] = useState(0);

  // Consumers spread props into a fresh object every render, so depending on
  // `config` itself would abort and restart resolution on each of the
  // consumer's re-renders — a loop that never settles. What resolution actually
  // depends on is the key, the host and the workflow id; the rest is read from
  // the ref at call time.
  const configRef = useRef(config);
  configRef.current = config;
  const { workflowId, apiKey, devUrl } = config;

  useEffect(() => {
    if (!workflowId) return;
    const controller = new AbortController();
    let live = true;
    setState({ status: 'resolving' });

    resolveWorkflow(configRef.current, controller.signal)
      // The flow's language pack, so its first screen does not open in English
      // and switch a moment later. Bounded: a slow network gets English, and
      // the pack swaps in when it lands (i18n/language-pack.ts).
      .then((result) => withLanguagePack(result))
      .then((result) => {
        if (!live) return;
        setState({ status: 'ready', mount: result });
      })
      .catch((err: unknown) => {
        // An abort is this component going away, not a failure to report.
        if (!live || controller.signal.aborted) return;
        setState({
          status: 'error',
          error: err instanceof VerificationError ? err : new VerificationError('unknown', String(err)),
        });
      });

    return () => {
      live = false;
      controller.abort();
    };
    // `attempt` re-runs this on Retry.
  }, [workflowId, apiKey, devUrl, attempt]);

  // The flow's Toden voice starts downloading as soon as the flow knows it, so
  // its clips are on the device before the liveness step's first prompt
  // (liveness/voicePreload.ts). Each settled config, so a reopened flow picks
  // up a voice the org changed meanwhile.
  useEffect(() => {
    if (state.status === 'ready') preloadFlowVoice(state.mount.config);
  }, [state]);

  // Marks the state `resolving` in the SAME update as the re-run, not one
  // commit later from the effect. A caller opens with `refresh()` and its own
  // "want open" flag together; with the previous answer still `ready` for that
  // one commit, the modal mounted, was torn down for the re-fetch and mounted
  // again, and iOS reported the teardown as a dismissal that closed the flow.
  const bump = useCallback(() => {
    if (configRef.current.workflowId) setState({ status: 'resolving' });
    setAttempt((n) => n + 1);
  }, []);

  return { state, retry: bump, refresh: bump };
}

const LANGUAGE_WAIT_MS = 3000;

/** The mount, once its language pack is on the device or after LANGUAGE_WAIT_MS. */
async function withLanguagePack<T extends { config: { apiKey: string; devUrl?: string; language?: string | null } }>(mount: T): Promise<T> {
  await Promise.race([
    preloadFlowLanguage(mount.config),
    new Promise<void>((resolve) => setTimeout(resolve, LANGUAGE_WAIT_MS)),
  ]);
  return mount;
}
