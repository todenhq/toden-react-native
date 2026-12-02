import { mergeServedWorkflow, type MountedWorkflow } from './workflowGate';
import type { SessionStartResponse } from './api-types';
import type { ResolvedVerificationConfig } from '../types/config';

// ---------------------------------------------------------------------------
// The workflow version a resumed session runs.
//
// Core pins every session to the workflow version it was started with, and
// /verify judges the submission by that pinned config. A workflow mount
// resolves the CURRENT version, so a session resumed after the org republished
// walked one flow while Core judged it by another: a session pinned at v56 had
// a bank account step, v61 had none, the SDK never showed the step and /verify
// refused with 422 bank_account_required (2026-12-02). A resumed session
// therefore runs the version pinned to it; a fresh session is started on the
// version just resolved, so there is nothing to switch.
// ---------------------------------------------------------------------------

/**
 * The config to switch the flow to, or null to keep the resolved one.
 *
 * Switches only when the session was resumed, Core named its version, that
 * version differs from the one the mount resolved, and the snapshot came with
 * it. An older server, a prop-configured session and a legacy row all keep the
 * resolved flow, as before.
 */
export function pinnedWorkflowConfig(
  mounted: MountedWorkflow,
  res: SessionStartResponse,
): ResolvedVerificationConfig | null {
  if (!res.resumed || !res.configSnapshot) return null;
  if (typeof res.workflowVersion !== 'number' || res.workflowVersion === mounted.version) return null;
  return mergeServedWorkflow(
    mounted.props,
    {
      config: res.configSnapshot,
      // The session's own applicant workflow when Core names one (null is
      // "none"); an older server that leaves the key out keeps the mount's.
      applicantWorkflow: 'applicantWorkflow' in res ? res.applicantWorkflow : mounted.applicantWorkflow,
    },
    mounted.baseUrl,
  );
}
