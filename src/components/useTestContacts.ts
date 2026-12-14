import { useEffect, useState } from 'react';

import type { VerificationState } from '../store/state';
import { useFlowState } from './runtime';
import { cachedSandboxList } from './sandboxListCache';
import { testIdsOffered } from '../lib/testIds';
import type { TestContact, TestContactChannel } from '../lib/testContacts';

type TestContactsApi = { sandboxTestContacts(channel: TestContactChannel, country?: string | null): Promise<TestContact[]> };

/** One list per API client, channel and (for phone) dial-code country (components/sandboxListCache.ts). */
export function testContactsFor(api: TestContactsApi, channel: TestContactChannel, country: string | null): Promise<TestContact[]> {
  const asked = channel === 'phone' ? country : null;
  return cachedSandboxList(api, `test-contacts/${channel}/${asked ?? ''}`, () => api.sandboxTestContacts(channel, asked));
}

/**
 * The server's test numbers (for the phone field's dial-code country, asked
 * again when it changes) or test emails, while the server environment
 * simulates sends; empty everywhere else and until they arrive.
 */
export function useTestContacts(channel: TestContactChannel, country: string | null | undefined): TestContact[] {
  const environment = useFlowState((s: VerificationState) => s.serverConfig.environment);
  const api = useFlowState((s: VerificationState) => s.api);
  const asked = channel === 'phone' ? (country ?? null) : null;
  // A phone list is built for one country: none is asked before the field knows its own.
  const ask = testIdsOffered(environment) && (channel === 'email' || asked !== null);
  const key = `${channel}/${asked ?? ''}`;
  const [rows, setRows] = useState<{ key: string; list: TestContact[] }>({ key: '', list: [] });
  useEffect(() => {
    if (!ask || !api) return;
    let live = true;
    void testContactsFor(api, channel, asked).then((list) => {
      if (live) setRows({ key, list });
    });
    return () => {
      live = false;
    };
  }, [ask, api, channel, asked, key]);
  return ask && rows.key === key ? rows.list : [];
}
