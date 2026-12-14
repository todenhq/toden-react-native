import { useEffect, useState } from 'react';

import type { VerificationState } from '../store/state';
import { useFlowState } from './runtime';
import { sampleDocumentsOffered, type SampleDocument } from '../lib/sampleDocuments';

type SampleApi = { sampleDocuments(): Promise<SampleDocument[]> };

// One list per API client: the samples change only with a server deploy.
const lists = new WeakMap<object, Promise<SampleDocument[]>>();

function listFor(api: SampleApi): Promise<SampleDocument[]> {
  let list = lists.get(api);
  if (!list) {
    // A failed list offers nothing and is asked again next time.
    list = api.sampleDocuments().catch(() => {
      lists.delete(api);
      return [];
    });
    lists.set(api, list);
  }
  return list;
}

/** The server's sample documents, in Sandbox only; empty everywhere else and until they arrive. */
export function useSampleDocuments(): SampleDocument[] {
  const environment = useFlowState((s: VerificationState) => s.serverConfig.environment);
  const api = useFlowState((s: VerificationState) => s.api);
  const offered = sampleDocumentsOffered(environment);
  const [samples, setSamples] = useState<SampleDocument[]>([]);
  useEffect(() => {
    if (!offered || !api) return;
    let live = true;
    void listFor(api).then((list) => {
      if (live) setSamples(list);
    });
    return () => {
      live = false;
    };
  }, [offered, api]);
  return offered ? samples : [];
}
