import { createVerificationApi } from './api';
import { VerificationApiError } from './api';
import { applyAppCountry } from '../lib/app-country';
import { normalizeAppearanceUrls, normalizeBrandingUrls, resolveBaseUrl } from './resolveUrl';
import { mergeWorkflowConfig, overlayApplicantWorkflow } from '../config/workflowMerge';
import { VerificationError } from '../types/verification';
import type { VerificationConfig, ResolvedVerificationConfig } from '../types/config';
import type { ServerConfigState } from '../store/serverConfig';
import type { ApplicantWorkflowPayload, WorkflowConfigPayload } from './api-types';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';
import { storeText } from '../store/text';
import { CAMERA_COLOUR_CHECK_KEY, servedColourCheckOff } from '../lib/camera-colour-switch';
import { TEST_RESULT_PICKER_KEY, servedTestResultPickerOn } from '../lib/testResult';
import { OS } from '../utils/platform';
import { warmPlayIntegrity } from './device-intel/attestation';

// ---------------------------------------------------------------------------
// Resolve-before-mount.
//
// A config carrying a `workflowId` needs the published flow BEFORE anything
// renders: the flow supplies `country`, the step toggles and the appearance, so
// mounting first would show the wrong flow and then rearrange it under the user.
// One round trip also returns the org's ID-type allowlist and branding, so the
// separate `/config` call is skipped entirely.
//
// Two things the Flutter SDK's gate does NOT have and this one must:
//
//   • a TIMEOUT — its barrier is `barrierDismissible: false` with no deadline,
//     so a request that never settles (a captive-portal Wi-Fi, a dead VPN) hangs
//     the user on a spinner with no way out;
//   • CANCELLATION — closing the sheet mid-resolve leaves the request in flight
//     and its completion handler pointed at a screen that is gone.
//
// Both live here rather than in the component, so a caller cannot forget them.
// ---------------------------------------------------------------------------

/** How long to wait for a workflow before giving up. */
export const WORKFLOW_RESOLVE_TIMEOUT_MS = 15_000;

export interface WorkflowGateResult {
  config: ResolvedVerificationConfig;
  /** Preloaded server config, so the flow skips its own `/config` fetch. */
  serverConfig: ServerConfigState;
  /** The published version this config is, and what it was merged over. */
  workflow: MountedWorkflow;
}

/**
 * A served workflow: `GET /workflows/:id`, or the config a session was pinned
 * to (`/session/start` configSnapshot). Core serves both in the same shape.
 */
export interface ServedWorkflow {
  config: WorkflowConfigPayload;
  applicantWorkflow?: ApplicantWorkflowPayload | null;
}

/**
 * The version a workflow mount resolved, with the inputs its config was merged
 * from. Core pins every session to the version it was started with and judges
 * the submission by it, so a session resumed across a republish must run its
 * own version: these are what merge that version exactly as this one was
 * (services/pinnedWorkflow.ts).
 */
export interface MountedWorkflow {
  version: number;
  props: VerificationConfig;
  baseUrl: string;
  applicantWorkflow: ApplicantWorkflowPayload | null | undefined;
}

/** Distinguishes "we gave up waiting" from "the server said no". */
export class WorkflowTimeoutError extends Error {
  constructor() {
    super('Timed out loading the verification workflow.');
    this.name = 'WorkflowTimeoutError';
    Object.setPrototypeOf(this, WorkflowTimeoutError.prototype);
  }
}

/** The failure as the gate's error screen words it, in the flow's language. */
function toVerificationError(err: unknown, t: TextFn = defaultText): VerificationError {
  if (err instanceof WorkflowTimeoutError) {
    return new VerificationError('network_error', t('general.error.serviceUnreachable'));
  }
  if (err instanceof VerificationApiError) {
    return new VerificationError(
      err.statusCode === 401 ? 'invalid_api_key' : 'invalid_workflow',
      err.statusCode === 401 ? t('general.error.invalidApiKey') : t('general.error.workflowNotLoadedSupport'),
    );
  }
  return new VerificationError('invalid_workflow', t('general.error.workflowNotLoaded'));
}

/**
 * Resolve the workflow and merge it over the props.
 *
 * `signal` aborts the request — pass the caller's so an abandoned resolve stops
 * consuming the network rather than merely being ignored. Rejects with a
 * {@link VerificationError}; the timeout surfaces as `network_error` because that is what
 * it is from the user's side.
 */
export async function resolveWorkflow(
  config: VerificationConfig,
  signal?: AbortSignal,
): Promise<WorkflowGateResult> {
  const baseUrl = resolveBaseUrl(config.apiKey, config.devUrl);
  const api = createVerificationApi(baseUrl, config.apiKey);

  // The deadline is ours, not the platform's: React Native's fetch has no
  // default request timeout, so without this a socket that is open but silent
  // never settles.
  const controller = new AbortController();
  const abort = (): void => controller.abort();
  signal?.addEventListener('abort', abort);
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, WORKFLOW_RESOLVE_TIMEOUT_MS);

  try {
    const res = await api.workflow(config.workflowId!, controller.signal);
    // Android signing: prepare Play Integrity now, so it is ready by submit.
    warmPlayIntegrity(OS, res.deviceAttestation?.playIntegrityCloudProjectNumber);
    return {
      config: mergeServedWorkflow(config, res, baseUrl),
      workflow: {
        version: res.workflow.version,
        props: config,
        baseUrl,
        applicantWorkflow: res.applicantWorkflow,
      },
      serverConfig: {
        status: 'ready',
        idTypes: res.idTypes,
        branding: normalizeBrandingUrls(res.branding, baseUrl),
        geoCountry: res.geoCountry,
        // The resolution route does not serve these yet, so a workflow mount
        // reads undefined and the address flow offers no search screen. That
        // degrades correctly, and the passthrough means it starts working the
        // day the server carries them.
        addressSearch: res.addressSearch,
        addressSearchMode: res.addressSearchMode,
        mapsFrameUrl: res.mapsFrameUrl ?? null,
        addressBook: res.addressBook,
        playIntegrityCloudProjectNumber: res.deviceAttestation?.playIntegrityCloudProjectNumber ?? null,
        environment: res.environment,
        // The platform's camera colour switch rides in the flow config
        // (lib/camera-colour-switch.ts); kept here, never on the merged config.
        ...(servedColourCheckOff(res.config?.[CAMERA_COLOUR_CHECK_KEY]) ? { cameraColourCheck: false } : {}),
        // The tester's "Test result" card rides the flow config too (lib/testResult.ts).
        ...(servedTestResultPickerOn(res.config?.[TEST_RESULT_PICKER_KEY]) ? { testResultPicker: true } : {}),
        fatal: false,
      },
    };
  } catch (err) {
    // An abort we caused by the deadline reads as a timeout; an abort the
    // caller caused is a cancellation and must propagate untranslated, so the
    // caller can tell "the user left" from "this failed".
    if (timedOut) throw toVerificationError(new WorkflowTimeoutError(), storeText(config));
    if (signal?.aborted) throw err;
    throw toVerificationError(err, storeText(config));
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

/**
 * A served workflow merged over the props: the flow wins on every key it
 * defines and the props fill the gaps. One function for the resolved workflow
 * and a session's pinned snapshot, so a resumed session's flow is built exactly
 * as a freshly resolved one is.
 */
export function mergeServedWorkflow(
  props: VerificationConfig,
  served: ServedWorkflow,
  baseUrl: string,
): ResolvedVerificationConfig {
  // KYB: the mapped applicant workflow's capture template overlays the merged
  // config (and its id is recorded for stamping), see overlayApplicantWorkflow.
  // The merge lets the workflow's country replace the app's, so the app's own
  // `country` is applied last, onto the countries the workflow offers
  // (lib/app-country.ts).
  return applyAppCountry(
    overlayApplicantWorkflow(
      served.applicantWorkflow,
      mergeWorkflowConfig(
        normalizeAppearanceUrls(served.config, baseUrl),
        props as unknown as Record<string, unknown>,
      ),
    ) as unknown as ResolvedVerificationConfig,
    props.country,
  );
}

/**
 * The config to mount with when there is no workflow to resolve.
 *
 * Without a `workflowId` the consumer must supply `country` themselves — the
 * flow cannot pick ID types, guides or endpoints without one. Failing here with
 * a named error beats the alternative, which is a flow that mounts and then
 * shows an empty ID-type list.
 */
export function requireCountry(config: VerificationConfig): ResolvedVerificationConfig {
  if (!config.country) {
    throw new VerificationError(
      'invalid_config',
      'A `country` is required unless you pass a `workflowId`.',
    );
  }
  return config as ResolvedVerificationConfig;
}
