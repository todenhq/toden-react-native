// ---------------------------------------------------------------------------
// Merging a resolved workflow over the consumer's props.
//
// A published flow is the org's authored template; the props are the
// developer's code. The flow WINS on every key it defines, and props fill the
// gaps — so mounting with `workflowId` gives the org control over the flow's
// shape without the developer having to mirror every builder change.
//
// Mirrors the web SDK's `lib/workflow-merge.ts`.
// ---------------------------------------------------------------------------

import type { VoiceGuidanceOption } from '../types/appearance';
import { mergeVoiceGuidance } from './voiceGuidance';
import { CAMERA_COLOUR_CHECK_KEY } from '../lib/camera-colour-switch';

/**
 * The prop keys a published flow may override. Exactly the template surface —
 * runtime data (apiKey, devUrl, userId, userData, metadata, callbacks) is never
 * flow-controlled and always comes from the consumer's code.
 */
export const WORKFLOW_KEYS = [
  'subjectType',
  'scope',
  'business',
  'country',
  'countries',
  'idTypes',
  'idSelectionLayout',
  'multiId',
  'enableSelfie',
  'enableDocumentCapture',
  'allowDocumentUpload',
  'allowDocumentScan',
  'documentReview',
  'documentAudio',
  'livenessAudio',
  'enableLiveness',
  'livenessMode',
  'flashSequenceLength',
  // The failed liveness checks allowed before the server declines the session
  // (lib/liveness-attempts).
  'maxLivenessAttempts',
  // The light theme and full brightness while the liveness camera is on
  // (lib/bright-screen).
  'livenessBrightScreen',
  // The face icon that acts out each liveness gesture
  // (screens/liveness/GestureNarrator).
  'livenessGestureGuide',
  // Head directions or the classic gestures, and how many directions
  // (liveness/challengeManager.ts).
  'livenessGestureSet',
  'livenessDirectionCount',
  'selfieReview',
  'biometric',
  'deviceIntelligence',
  'keyPeopleLinkRecovery',
  'consentStep',
  // Unposed front-camera frames taken during document capture (lib/silentCapture).
  'silentCapture',
  'requireMobileDevice',
  'voiceGuidance',
  'showThemeToggle',
  'progressStyle',
  'disableClose',
  'appearance',
  'consent',
  'success',
  // Custom copy by language then key (see i18n/). Replaced wholesale, like consent.
  'texts',
  'emailVerification',
  'phoneVerification',
  'questionnaire',
  'bankAccount',
  'proofOfAddress',
  'supportingDocuments',
  'addressCollection',
  'nfc',
  // Set only on a session a reviewer sent back, never on a published flow.
  'resubmit',
] as const;

export type WorkflowKey = (typeof WORKFLOW_KEYS)[number];

/**
 * Merge a resolved flow config over the consumer's props — flow wins on every
 * key it DEFINES; an absent key leaves the prop alone (which is how a flow that
 * only sets, say, `livenessMode` doesn't wipe a prop-supplied `userId`).
 *
 * `appearance` and `biometric` merge shallowly with flow keys winning
 * per-field, so a flow that only sets `primaryColor` doesn't wipe a
 * prop-supplied `logo`, and a flow that only switches the selfie review on
 * doesn't wipe a host app's `doneButton: false`.
 *
 * `voiceGuidance` is the exception: the prop sits over the flow's value, key
 * by key (config/voiceGuidance.ts).
 *
 * Pure and side-effect free.
 */
export function mergeWorkflowConfig<P extends Record<string, unknown>>(
  flowConfig: Record<string, unknown>,
  props: P,
): P {
  const merged: Record<string, unknown> = { ...props };
  // The platform's camera colour switch is never the integrator's to set: a
  // prop of that name is dropped, and the flow's value is read into the server
  // config instead (services/workflowGate.ts, lib/camera-colour-switch.ts).
  delete merged[CAMERA_COLOUR_CHECK_KEY];

  for (const key of WORKFLOW_KEYS) {
    const value = flowConfig[key];
    if (value === undefined) continue;
    if (key === 'appearance' || key === 'biometric') {
      const propBlock = props[key];
      merged[key] = {
        ...(typeof propBlock === 'object' && propBlock !== null ? propBlock : {}),
        ...(value as Record<string, unknown>),
      };
    } else if (key === 'voiceGuidance') {
      // The one key where the PROP wins, key by key: the voice contract lets
      // an app override the voice an org admin picked (config/voiceGuidance).
      merged[key] = mergeVoiceGuidance(value, props[key] as VoiceGuidanceOption | undefined);
    } else {
      merged[key] = value;
    }
  }

  // The flow's language is a default: the integrator's own `language` prop
  // (it usually knows the person's language) wins over it.
  if (props['language'] === undefined && typeof flowConfig['language'] === 'string') {
    merged['language'] = flowConfig['language'];
  }
  if (props['languageSelector'] === undefined && typeof flowConfig['languageSelector'] === 'boolean') {
    merged['languageSelector'] = flowConfig['languageSelector'];
  }

  // A multi-region flow declares its ID offering inside countries[], where a
  // country pinning nothing already means "every granted ID for that country",
  // and leaves the top-level list unset. The consumer's prop must not survive
  // there: IdTypeStep falls back to the top-level list for a country that pins
  // none of its own, so a hardcoded ['bvn','nin','passport'] silently reduced a
  // 58-country flow to three NG types. A flow that sets its OWN top-level list
  // still wins, so single-country flows are untouched.
  const flowCountries = flowConfig['countries'];
  if (flowConfig['idTypes'] === undefined && Array.isArray(flowCountries) && flowCountries.length > 0) {
    delete merged['idTypes'];
  }

  // Business (KYB) workflows carry no top-level country — fall back to the
  // registry country so downstream code that expects one never sees undefined.
  // The business submission reads business.country anyway.
  if (merged['country'] === undefined && flowConfig['subjectType'] === 'business') {
    const business = flowConfig['business'] as { country?: string } | undefined;
    if (business?.country) merged['country'] = business.country;
  }

  return merged as P;
}

/**
 * The template keys a mapped APPLICANT workflow (business.applicant.workflowId)
 * overlays onto a KYB mount — the individual capture-leg surface only. KYB
 * publish REJECTS these keys on the business config itself, so the overlay is
 * collision-free by construction. Contact OTPs, the questionnaire, branding and
 * device policy stay the KYB workflow's own. Mirrors the web SDK.
 */
const APPLICANT_LEG_KEYS = [
  'country',
  'countries',
  'idTypes',
  'idSelectionLayout',
  'multiId',
  'enableSelfie',
  'enableDocumentCapture',
  'allowDocumentUpload',
  'allowDocumentScan',
  'documentReview',
  'documentAudio',
  'livenessAudio',
  'enableLiveness',
  'livenessMode',
  'flashSequenceLength',
  'maxLivenessAttempts',
  'livenessBrightScreen',
  'livenessGestureGuide',
  // Head directions or the classic gestures, and how many directions
  // (liveness/challengeManager.ts).
  'livenessGestureSet',
  'livenessDirectionCount',
  'selfieReview',
  'nfc',
] as const;

/**
 * Overlay a resolved applicant workflow's capture template over an (already
 * workflow-merged) KYB config, recording its id as `applicantWorkflowId` so
 * the applicant's own submission is stamped with it. No-op when nothing was
 * mapped/resolved.
 */
export function overlayApplicantWorkflow<P extends Record<string, unknown>>(
  applicantWorkflow: { id: string; config: Record<string, unknown> } | null | undefined,
  merged: P,
): P {
  if (!applicantWorkflow) return merged;
  const out: Record<string, unknown> = { ...merged, applicantWorkflowId: applicantWorkflow.id };
  for (const key of APPLICANT_LEG_KEYS) {
    const value = applicantWorkflow.config[key];
    if (value !== undefined) out[key] = value;
  }
  return out as P;
}
