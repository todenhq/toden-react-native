import type { SessionMediaPreview } from '../services/api-types';

// ─── The pictures of a resumed session's uploads ────────────────────────────
//
// Saved progress carries media ids, never bytes, so a session closed and
// reopened knew each upload was there but had nothing to show for it: a blank
// ticked page where the document had been (user, 2026-12-12). The server serves
// a restored document's picture (`GET /session/:id/media/:mediaId`, document
// kinds only), so the tile shows the real file again.
//
// Only the ids that came back in the restored progress are asked for: the
// server serves nothing else, and a fresh upload has its local file anyway.
// Each picture is asked for once per session and media id; a refusal is kept
// (the server will not change its mind), anything else (offline, a server
// error) may be tried again by a later mount, never in a loop.
//
// The components read it through components/useRestoredPreview.ts.

/** The ids each session restored, by session id. */
const restoredBySession = new Map<string, Set<string>>();
/** Each picture's request, by session and media id. */
const requests = new Map<string, Promise<SessionMediaPreview>>();
/** Each picture that has arrived, read at once on a later mount (no skeleton flash). */
const settled = new Map<string, SessionMediaPreview>();

const keyOf = (sessionId: string, mediaId: string): string => `${sessionId}/${mediaId}`;

const text = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const records = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : [];

/**
 * The document media ids a resumed session's saved progress names: the ID's
 * sides (and each committed multi-ID check's), proof of address, supporting
 * documents (a drawn signature among them) and company documents. Never a
 * selfie or a video, which the server does not serve.
 */
export function restoredDocumentMediaIds(progress: { mediaIds?: unknown; data?: unknown }): string[] {
  const media = (progress.mediaIds ?? {}) as Record<string, unknown>;
  const data = (progress.data ?? {}) as Record<string, unknown>;
  const app = (data['businessApplication'] ?? {}) as Record<string, unknown>;
  const ids = [
    text(media['documentFront']),
    text(media['documentBack']),
    text(media['proofOfAddress']),
    ...records(data['supportingDocuments']).map((doc) => text(doc['mediaId'])),
    ...records(app['documents']).map((doc) => text(doc['mediaId'])),
    ...records(data['multiIdSlots']).flatMap((slot) => [text(slot['documentFront']), text(slot['documentBack'])]),
  ];
  return [...new Set(ids.filter((id): id is string => id !== null))];
}

/** Notes the ids a session restored: only these are ever asked for. */
export function rememberRestoredMedia(sessionId: string, mediaIds: readonly string[]): void {
  if (!sessionId || mediaIds.length === 0) return;
  const held = restoredBySession.get(sessionId) ?? new Set<string>();
  for (const id of mediaIds) held.add(id);
  restoredBySession.set(sessionId, held);
}

/** This id came back in the session's restored progress. */
export function isRestoredMedia(sessionId: string | null | undefined, mediaId: string | null | undefined): boolean {
  if (!sessionId || !mediaId) return false;
  return restoredBySession.get(sessionId)?.has(mediaId) === true;
}

/** The picture, when it has already arrived. */
export function settledRestoredPreview(sessionId: string, mediaId: string): SessionMediaPreview | null {
  return settled.get(keyOf(sessionId, mediaId)) ?? null;
}

/** A refusal (4xx): the server will answer the same again. */
function isRefusal(err: unknown): boolean {
  const status = (err as { statusCode?: unknown } | null)?.statusCode;
  return typeof status === 'number' && status >= 400 && status < 500;
}

/** One restored picture, asked for once per session and media id. */
export function loadRestoredPreview(
  load: (sessionId: string, mediaId: string) => Promise<SessionMediaPreview>,
  sessionId: string,
  mediaId: string,
): Promise<SessionMediaPreview> {
  const key = keyOf(sessionId, mediaId);
  const held = requests.get(key);
  if (held) return held;
  const request = load(sessionId, mediaId).then(
    (preview) => {
      settled.set(key, preview);
      return preview;
    },
    (err: unknown) => {
      // Offline or a server error: a later mount may ask again.
      if (!isRefusal(err)) requests.delete(key);
      throw err;
    },
  );
  requests.set(key, request);
  return request;
}

/** Where a restored picture has got to. `idle`: nothing to fetch (a fresh upload, or no id). */
export type RestoredPreviewState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; preview: SessionMediaPreview }
  | { status: 'failed' };

export const RESTORED_IDLE: RestoredPreviewState = { status: 'idle' };
export const RESTORED_LOADING: RestoredPreviewState = { status: 'loading' };
export const RESTORED_FAILED: RestoredPreviewState = { status: 'failed' };

/** What an uploaded page draws. */
export type UploadedPageView =
  | { kind: 'photo'; uri: string }
  | { kind: 'pdf' }
  | { kind: 'loading' }
  | { kind: 'placeholder' };

/**
 * The page for an upload: the restored picture when the upload came back
 * with the session (a restored record's own local path is from the earlier
 * run, so the server's copy wins), else the local file as before. A picture
 * that cannot load falls back to the ticked page, never a broken image.
 */
export function uploadedPageView(
  local: { uri: string; isPdf: boolean } | null,
  restored: RestoredPreviewState,
): UploadedPageView {
  switch (restored.status) {
    case 'loading':
      return { kind: 'loading' };
    case 'failed':
      return { kind: 'placeholder' };
    case 'ready':
      return restored.preview.isPdf ? { kind: 'pdf' } : { kind: 'photo', uri: restored.preview.uri };
    default:
      if (local?.isPdf) return { kind: 'pdf' };
      return local ? { kind: 'photo', uri: local.uri } : { kind: 'placeholder' };
  }
}

/** What a kept signature's tile draws: the drawing in hand, else the restored picture. */
export type SignatureTileView = { kind: 'drawing' } | { kind: 'image'; uri: string } | { kind: 'loading' } | { kind: 'pen' };

export function signatureTileView(hasDrawing: boolean, restored: RestoredPreviewState): SignatureTileView {
  if (hasDrawing) return { kind: 'drawing' };
  if (restored.status === 'loading') return { kind: 'loading' };
  if (restored.status === 'ready' && !restored.preview.isPdf) return { kind: 'image', uri: restored.preview.uri };
  return { kind: 'pen' };
}

/** Forgets every session's restored ids and pictures (tests). */
export function clearRestoredMedia(): void {
  restoredBySession.clear();
  requests.clear();
  settled.clear();
}
