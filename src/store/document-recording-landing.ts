// ---------------------------------------------------------------------------
// Where a document recording that lands late belongs.
//
// A recording upload can land after the capture step has moved on: on a
// multi-ID run its ID may be committed as a slot by then, held behind a
// reopened ID, kept as a draft, or set aside by "Choose another country". It
// belongs beside the still it was captured with, wherever that still now is,
// and nowhere else: written into the working capture instead, it was filed
// under the next ID (or the run's top level). A still that is nowhere any
// more was retaken, so its recording is dropped.
//
// Pure, so it is tested without mounting React Native. Split from
// verificationStore.ts (200-line rule).
// ---------------------------------------------------------------------------

import type { DocumentRecordingSide } from '../lib/documentRecordings';
import type { MultiIdSlot, VerificationMediaIds, VerificationState } from './state';

type LandingState = Pick<
  VerificationState,
  'mediaIds' | 'multiIdSlots' | 'multiIdHeldSlots' | 'multiIdDrafts' | 'documentCountryHint'
>;

type DocumentIds = Pick<VerificationMediaIds, 'documentFront' | 'documentBack' | 'documentFrontVideo' | 'documentBackVideo'>;

const STILL = { front: 'documentFront', back: 'documentBack' } as const;
const RECORDING = { front: 'documentFrontVideo', back: 'documentBackVideo' } as const;

/** These ids with the recording set, when they hold the still; else null. */
function landedIn<T extends DocumentIds>(ids: T, side: DocumentRecordingSide, still: string, recording: string): T | null {
  return ids[STILL[side]] === still ? { ...ids, [RECORDING[side]]: recording } : null;
}

function slotsWith(slots: MultiIdSlot[], side: DocumentRecordingSide, still: string, recording: string) {
  let changed = false;
  const next = slots.map((slot) => {
    const landed = landedIn(slot, side, still, recording);
    if (!landed) return slot;
    changed = true;
    return landed;
  });
  return changed ? next : null;
}

/**
 * The state change that files [recording] beside the still [still] of [side],
 * wherever it is held; null when no capture holds that still any more.
 */
export function withDocumentRecording(
  s: LandingState,
  side: DocumentRecordingSide,
  still: string,
  recording: string,
): Partial<LandingState> | null {
  const patch: Partial<LandingState> = {};
  const mediaIds = landedIn(s.mediaIds, side, still, recording);
  if (mediaIds) patch.mediaIds = mediaIds;
  const slots = slotsWith(s.multiIdSlots, side, still, recording);
  if (slots) patch.multiIdSlots = slots;
  const held = slotsWith(s.multiIdHeldSlots, side, still, recording);
  if (held) patch.multiIdHeldSlots = held;
  if (s.multiIdDrafts) {
    let draftsChanged = false;
    const drafts: Record<number, MultiIdSlot> = {};
    for (const [key, draft] of Object.entries(s.multiIdDrafts)) {
      const landed = landedIn(draft, side, still, recording);
      if (landed) draftsChanged = true;
      drafts[Number(key)] = landed ?? draft;
    }
    if (draftsChanged) patch.multiIdDrafts = drafts;
  }
  const hint = s.documentCountryHint;
  const hintIds = hint ? landedIn(hint.mediaIds, side, still, recording) : null;
  if (hint && hintIds) patch.documentCountryHint = { ...hint, mediaIds: hintIds };
  return Object.keys(patch).length > 0 ? patch : null;
}

/** The document stills a submission now would send: the working capture's
 *  and every committed multi-ID check's. */
export function submittedDocumentStills(s: Pick<LandingState, 'mediaIds' | 'multiIdSlots'>): Set<string> {
  const stills = new Set<string>();
  for (const ids of [s.mediaIds, ...s.multiIdSlots]) {
    if (ids.documentFront) stills.add(ids.documentFront);
    if (ids.documentBack) stills.add(ids.documentBack);
  }
  return stills;
}
