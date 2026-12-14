import { VerificationApiError } from '../../services/api';
import type { Reply } from './engineHarness';

// ─── A scripted Core for the contact step's hook tests ───────────────────────
//
// `contactCodeFlowHook*.test.ts` run `useContactCodeFlow` under the hook
// runner with the store faked. This is the fake api: each call records its
// path, waits for a hold on it, then takes the next scripted reply (`null` is
// no answer at all). `jest.mock` factories cannot import, so the suites call
// `createFlowApi(state)` from their own `mock`-prefixed store.

export interface FlowApiState {
  calls: string[];
  replies: Map<string, Reply[]>;
  held: Map<string, Promise<void>>;
}

export const newFlowApiState = (): FlowApiState => ({ calls: [], replies: new Map(), held: new Map() });

export function createFlowApi(state: FlowApiState) {
  const next = async (path: string) => {
    state.calls.push(path);
    await state.held.get(path);
    const reply = state.replies.get(path)!.shift()!;
    if (reply === null) throw new TypeError('Network request failed');
    return reply;
  };
  const clock = () => ({ date: null, retryAfter: null, receivedAtMs: Date.now() });
  const refusal = (r: NonNullable<Reply>) =>
    new VerificationApiError('refused', r.status, typeof r.body?.error === 'string' ? r.body.error : undefined, r.body ?? {});
  return {
    async contactSendTimed() {
      const r = (await next('/contact/send'))!;
      if (r.status >= 300) throw refusal(r);
      return { status: r.status, body: r.body, clock: clock() };
    },
    async contactResend() {
      const r = (await next('/contact/resend'))!;
      return { kind: 'http', status: r.status, body: r.body, clock: clock(), error: r.status < 300 ? null : refusal(r) };
    },
    async contactChallengeStatus() {
      return { kind: 'transport', clock: clock(), error: new TypeError('offline') };
    },
    async contactCheck() {
      const r = (await next('/contact/check'))!;
      if (r.status >= 300) throw refusal(r);
      return { token: 'proof_1' };
    },
  };
}
