// ─── A WhatsApp code Core may still text instead ─────────────────────────────
//
// Core's automatic SMS fallback (E2E K-WEB-SMS-SWITCH): `accepted` means
// WhatsApp took the message, not that it arrived, and Core texts the code by
// itself when no delivery report comes in time. Until a status read names
// SMS the step keeps asking, with backoff (`WHATSAPP_WATCH_DELAYS_MS`, a
// minute over the same 10 polls), so it can say so and drop "Text me
// instead" before the person asks for a second SMS. Mirrors the web SDK's
// lib/contact-engine-store.ts and Flutter's config/contact_engine_watch.dart.

import type { EngineState } from './contact-engine-model';

/** The waits before each poll of such a code: 3 s four times, then backing off, 60 s in all. */
export const WHATSAPP_WATCH_DELAYS_MS: readonly number[] = [3000, 3000, 3000, 3000, 6000, 6000, 6000, 9000, 9000, 12000];

/** A WhatsApp code in engine mode that Core has not (yet) texted instead. */
export const watchesWhatsapp = (state: EngineState): boolean =>
  state.mode === 'engine' && state.serverChannel === 'whatsapp' && !state.smsFallback;

/** The delivery may still change: pending, unknown, or a WhatsApp code Core may still text instead. */
export const deliveryOpen = (state: EngineState): boolean =>
  state.delivery?.status === 'pending' || state.delivery?.status === 'unknown' ||
  (state.delivery?.status === 'accepted' && watchesWhatsapp(state));
