import { useEffect, useState } from 'react';

import type { VerificationState } from '../store/state';
import { useFlowState } from './runtime';
import { cachedSandboxList } from './sandboxListCache';
import { testIdsOffered, type SandboxTestId } from '../lib/testIds';

type TestIdsApi = { sandboxTestIds(country: string, idType: string): Promise<SandboxTestId[]> };

// One list per API client and ID type (components/sandboxListCache.ts).
function listFor(api: TestIdsApi, country: string, idType: string): Promise<SandboxTestId[]> {
  return cachedSandboxList(api, `test-ids/${country}/${idType}`, () => api.sandboxTestIds(country, idType));
}

/**
 * The server's test IDs for this ID type, while `wanted` (a number-only ID) and
 * the server environment simulates them; empty everywhere else and until they arrive.
 */
export function useTestIds(country: string, idType: string | null | undefined, wanted: boolean): SandboxTestId[] {
  const environment = useFlowState((s: VerificationState) => s.serverConfig.environment);
  const api = useFlowState((s: VerificationState) => s.api);
  const ask = wanted && Boolean(idType) && testIdsOffered(environment);
  const key = `${country}/${idType ?? ''}`;
  const [rows, setRows] = useState<{ key: string; list: SandboxTestId[] }>({ key: '', list: [] });
  useEffect(() => {
    if (!ask || !api || !idType) return;
    let live = true;
    void listFor(api, country, idType).then((list) => {
      if (live) setRows({ key, list });
    });
    return () => {
      live = false;
    };
  }, [ask, api, country, idType, key]);
  return ask && rows.key === key ? rows.list : [];
}
