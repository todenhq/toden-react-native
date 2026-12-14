import { useEffect, useState } from 'react';

import { useFlowState, useVerificationStore } from '../../components/runtime';
import { getScanSides } from '../../config/idTypes';
import {
  resumedDocumentPreview,
  resumedDocumentSides,
  type DocumentCapturePreview,
  type ResumedDocumentSides,
} from '../../lib/documentCapturePreview';
import { isRestoredMedia, loadRestoredPreview, settledRestoredPreview } from '../../lib/restoredMedia';

// The review a resumed session's ID reopens on (lib/documentCapturePreview.ts
// resumedDocumentSides): its sides' photos fetched from the server
// (lib/restoredMedia.ts). Decided once, at mount, as the in-memory review is:
// a retake later in the step never brings it back.

export type ResumedDocumentReview =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'ready'; preview: DocumentCapturePreview };

const NONE: ResumedDocumentReview = { status: 'none' };

/** The review straight away, when both photos have already arrived. */
function settledReview(sessionId: string, sides: ResumedDocumentSides): DocumentCapturePreview | null {
  const front = settledRestoredPreview(sessionId, sides.front);
  const back = sides.back ? settledRestoredPreview(sessionId, sides.back) : null;
  return front ? resumedDocumentPreview(sides, front, back) : null;
}

export function useResumedDocumentReview(): ResumedDocumentReview {
  const store = useVerificationStore();
  const api = useFlowState((s) => s.api);
  const [start] = useState(() => {
    const s = store.getState();
    const sessionId = s.sessionId;
    if (!sessionId) return null;
    const twoSided = s.selectedIdType ? getScanSides(s.selectedIdType) === 'front_and_back' : false;
    const sides = resumedDocumentSides(s, twoSided, (id) => isRestoredMedia(sessionId, id));
    return sides ? { sessionId, sides } : null;
  });
  const [review, setReview] = useState<ResumedDocumentReview>(() => {
    if (!start) return NONE;
    const ready = settledReview(start.sessionId, start.sides);
    return ready ? { status: 'ready', preview: ready } : { status: 'loading' };
  });

  useEffect(() => {
    if (!start || review.status !== 'loading') return undefined;
    let live = true;
    const load = (sid: string, id: string) => api.sessionMediaPreview(sid, id);
    const { sessionId, sides } = start;
    Promise.all([
      loadRestoredPreview(load, sessionId, sides.front),
      sides.back ? loadRestoredPreview(load, sessionId, sides.back) : Promise.resolve(null),
    ]).then(
      ([front, back]) => {
        if (!live) return;
        const preview = resumedDocumentPreview(sides, front, back);
        setReview(preview ? { status: 'ready', preview } : NONE);
      },
      // A side that cannot load leaves the camera, as before.
      () => {
        if (live) setReview(NONE);
      },
    );
    return () => {
      live = false;
    };
    // Once, at mount: the review's own state takes over from there.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return review;
}
