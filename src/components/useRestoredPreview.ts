import { useEffect, useState } from 'react';

import { useFlowState } from './runtime';
import {
  RESTORED_FAILED,
  RESTORED_IDLE,
  RESTORED_LOADING,
  isRestoredMedia,
  loadRestoredPreview,
  settledRestoredPreview,
  type RestoredPreviewState,
} from '../lib/restoredMedia';

// The picture of a resumed session's upload (lib/restoredMedia.ts), for the
// tile that shows it. Idle for anything that did not come back with the
// session (a fresh upload has its own file), so nothing is fetched for it.

export function useRestoredPreview(mediaId: string | null | undefined): RestoredPreviewState {
  const sessionId = useFlowState((s) => s.sessionId);
  const api = useFlowState((s) => s.api);
  const wanted = sessionId && mediaId && isRestoredMedia(sessionId, mediaId) ? mediaId : null;
  const initial = (): RestoredPreviewState => {
    if (!wanted || !sessionId) return RESTORED_IDLE;
    const preview = settledRestoredPreview(sessionId, wanted);
    return preview ? { status: 'ready', preview } : RESTORED_LOADING;
  };
  // Keyed by the id it is for, so a changed id never shows the last one's picture.
  const [held, setHeld] = useState<{ id: string | null; state: RestoredPreviewState }>(() => ({
    id: wanted,
    state: initial(),
  }));

  useEffect(() => {
    if (!wanted || !sessionId) return undefined;
    let live = true;
    loadRestoredPreview((sid, id) => api.sessionMediaPreview(sid, id), sessionId, wanted).then(
      (preview) => {
        if (live) setHeld({ id: wanted, state: { status: 'ready', preview } });
      },
      () => {
        if (live) setHeld({ id: wanted, state: RESTORED_FAILED });
      },
    );
    return () => {
      live = false;
    };
  }, [api, sessionId, wanted]);

  if (!wanted || !sessionId) return RESTORED_IDLE;
  return held.id === wanted ? held.state : initial();
}
