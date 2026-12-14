import { useCallback, useMemo, useRef, useState } from 'react';

import { savePhoto, type PendingPhoto } from '../lib/photoSave';
import type { CapturedPhoto } from '../components/viewfinder/photoMode';

// ---------------------------------------------------------------------------
// The step's side of a camera photo (lib/photoSave.ts): which photo is being
// saved behind its preview, Retry for the same photo, and dropping it when the
// person retakes or leaves it. One at a time, as there is one camera.
// ---------------------------------------------------------------------------

type Job = { key: string; photo: CapturedPhoto; run: (photo: CapturedPhoto) => Promise<boolean> };

export function usePhotoSave(): {
  pending: PendingPhoto | null;
  /** Show `photo` for `key` now, and save it with `run` behind it. */
  start: (key: string, photo: CapturedPhoto, run: (photo: CapturedPhoto) => Promise<boolean>) => void;
  /** The same photo again, after a failure. */
  retry: () => void;
  /** Forget it (a retake, or the document removed). */
  discard: () => void;
} {
  const [pending, setPending] = useState<PendingPhoto | null>(null);
  const job = useRef<Job | null>(null);
  // A newer photo (or a discard) wins: a slower, older save reports nothing.
  const run = useRef(0);

  const start = useCallback((key: string, photo: CapturedPhoto, save: Job['run']) => {
    job.current = { key, photo, run: save };
    const id = ++run.current;
    void savePhoto(
      () => save(photo),
      (status) => {
        if (run.current !== id) return;
        setPending(status ? { key, uri: photo.uri, status } : null);
        if (!status) job.current = null;
      },
    );
  }, []);

  const retry = useCallback(() => {
    const last = job.current;
    if (last) start(last.key, last.photo, last.run);
  }, [start]);

  const discard = useCallback(() => {
    run.current += 1;
    job.current = null;
    setPending(null);
  }, []);

  return useMemo(() => ({ pending, start, retry, discard }), [pending, start, retry, discard]);
}
