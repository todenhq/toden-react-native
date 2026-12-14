import { compactDrawing, type SignatureDrawing } from '../lib/signature';
import { SDK_VERSION } from './deviceMetadata';
import { businessSearchQuery, type BusinessSearchParams } from '../config/businessSearch';
import { readLivenessFailed, type LivenessFailedResult } from '../lib/liveness-attempts';
import { createContactEngineApi } from './contactEngineApi';
import { parseDirectionPlan, type DirectionPlan, type PlanRequest } from '../liveness/directionPlan';
import type {
  AddressBookAddressesResponse,
  AddressBookCodeResponse,
  AddressBookLookupResponse,
  AddressReverseResult,
  AddressSearchHit,
  BusinessCompanyTypesResponse,
  BusinessRegionsResponse,
  BusinessSearchResponse,
  BusinessSelectResponse,
  RegistryOfficer,
  ContactCheckResponse,
  DocumentCaptureCheckRequest,
  DocumentCaptureCheckResponse,
  SelfieCaptureCheckRequest,
  SelfieCaptureCheckResponse,
  NfcChallengeResponse,
  ContactSendResponse,
  DeviceChallengeResponse,
  HealthResponse,
  MediaUploadType,
  PlaceSuggestion,
  ResolvedPlace,
  SdkConfigResponse,
  SessionStartResponse,
  SessionSummaryResponse,
  UploadFile,
  UploadOptions,
  UploadResponse,
  VerificationStatusResponse,
  VerifyRequest,
  VerifyResponse,
  WorkflowResolutionResponse,
  SampleDocument,
  SessionMediaPreview,
} from './api-types';
import { isNetworkFailure, networkErrorDetail, recordJourneyEvent } from '../lib/step-log';
import { sampleIdOf, sampleImageOnServer } from '../lib/sampleDocuments';
import { sandboxTestIdsFrom, type SandboxTestId } from '../lib/testIds';
import { testContactsFrom, type TestContact, type TestContactChannel } from '../lib/testContacts';
import { bytesToBase64 } from '../lib/authed-image';
import { persistentDeviceId } from './fingerprint-sources';
import { uploadCamera } from '../lib/capture-cameras';
import { UPLOAD_TIMEOUT_MS, UploadTimeoutError } from '../lib/uploadError';
import type { BiometricConsentAgreeRequest, BiometricConsentCheckRequest } from '../lib/biometricConsent';
import { uploadFileMetadata } from '../lib/file-metadata';

// The HTTP contract lives in ./api-types and is re-exported here, so importers
// keep a single entry point for both the client and the shapes it exchanges.
export * from './api-types';

// ---------------------------------------------------------------------------
// HTTP client — talks to the only endpoints the SDK calls (upload / verify /
// status / config / health). Mirrors the web SDK's `services/api.ts`. Multipart
// uploads append a real `Blob` (read from the local file URI via `uriToBlob`),
// NOT the classic RN `{ uri, name, type }` part — Expo SDK 54+ installs a
// WinterCG `fetch` whose serializer rejects the `{ uri }` form.
// ---------------------------------------------------------------------------

export class VerificationApiError extends Error {
  statusCode: number;
  code?: string;
  body?: Record<string, unknown>;

  constructor(message: string, statusCode: number, code?: string, body?: Record<string, unknown>) {
    super(message);
    this.name = 'KYCApiError'; // the earlier name, kept: callers may match on it;
    this.statusCode = statusCode;
    this.code = code;
    this.body = body;
    Object.setPrototypeOf(this, VerificationApiError.prototype);
  }
}

function baseHeaders(apiKey: string): Record<string, string> {
  return {
    Authorization: `Bearer ${apiKey}`,
    'X-SDK-Version': SDK_VERSION,
  };
}

/**
 * Read a local file URI (`file://…`, `content://…`, `ph://…`) into a Blob.
 *
 * Uses `XMLHttpRequest` (not the global `fetch`) on purpose: React Native's XHR
 * has built-in blob support for local URIs and is NOT shadowed by the WinterCG
 * `fetch` Expo installs — so this works regardless of which `fetch` is global.
 * The resulting Blob is what the multipart upload appends (Expo-fetch's
 * serializer accepts a Blob; the classic RN `{ uri }` part it rejects).
 */
function uriToBlob(uri: string, mimeType: string): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', uri, true);
    xhr.responseType = 'blob';
    xhr.onload = () => {
      const blob = xhr.response as Blob | null;
      if (blob) {
        // ALWAYS re-type the part, never only when the platform inferred
        // nothing. Its guess comes from the URI's extension and describes the
        // file we PICKED, not the one we are sending: an iPhone gallery photo
        // arrives as HEIC, gets transcoded to JPEG on the way here, and the
        // part still went out labelled image/heic — which the server refuses,
        // so most camera-roll uploads failed with a message that blamed the
        // document. `mimeType` is the normalised type the bytes actually are.
        resolve(blob.type === mimeType ? blob : blob.slice(0, blob.size, mimeType));
      } else {
        reject(new Error(`Could not read file at ${uri}`));
      }
    };
    xhr.onerror = () => reject(new Error(`Failed to read file at ${uri}`));
    xhr.send();
  });
}

async function handleResponse<T>(res: Response): Promise<T> {
  // Some endpoints return an empty body — read as text first so JSON.parse
  // isn't called on "" (which throws).
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }
  if (!res.ok) {
    const errObj = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
    const message = String(errObj.message ?? errObj.error ?? `Request failed with status ${res.status}`);
    const code = typeof errObj.error === 'string' ? errObj.error : undefined;
    throw new VerificationApiError(message, res.status, code, errObj);
  }
  return data as T;
}

const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const VIDEO_MIME_TYPES = ['video/webm', 'video/mp4'] as const;
const POA_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/webm': 'webm',
  'video/mp4': 'mp4',
  'application/pdf': 'pdf',
};

/**
 * Drop codec params from a file's type (e.g. `video/mp4;codecs=...` →
 * `video/mp4`) and fall back to a sane default per media kind when the value
 * isn't one the server recognizes. RN cameras record mp4, so videos default
 * to `video/mp4` (the web SDK defaults to `video/webm`).
 */
function normalizeMimeType(rawType: string | undefined, type: MediaUploadType): string {
  const base = (rawType?.split(';')[0] ?? '').trim().toLowerCase();
  const isVideo = type.endsWith('_video');
  const isPoa = type === 'proof_of_address' || type === 'business_document';
  const allowed: readonly string[] = isVideo
    ? VIDEO_MIME_TYPES
    : isPoa
      ? POA_MIME_TYPES
      : IMAGE_MIME_TYPES;
  if (allowed.includes(base)) return base;
  return isVideo ? 'video/mp4' : 'image/jpeg';
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

export interface VerificationApiOptions {
  /**
   * Resolves the per-install device id sent as `X-Myaza-Device-Id` on every
   * upload — the same value the submission's `fingerprint.deviceId` carries,
   * so the server can tell when one session's captures came from more than one
   * device. Absent (Device Intelligence off) means no header.
   */
  deviceId?: () => Promise<string | undefined>;
  /**
   * Told about every error response before it is thrown to the caller, so
   * the store can stop the flow on a terminal refusal (a declined session)
   * whichever call met it. Must not throw; a throw is ignored.
   */
  onRefusal?: (err: VerificationApiError) => void;
  /**
   * The attempt session every upload names as the form's `sessionId`, so the
   * server can count a document's uploads in one attempt and pair an upload
   * with the capture check run on it (as the web SDK sends it). Read at upload
   * time, because the client is built before the session starts. Empty, over
   * 64 characters or a throw sends none.
   */
  sessionId?: () => string | null | undefined;
  /**
   * Signed capture (liveness/signedCapture.ts): each file the app's own camera
   * took (`capture: 'camera'`) is hashed as it is uploaded, the same file the
   * request body carries, and the hash kept beside the media id the server
   * answered. A file picked from the gallery or a file picker, a sample, or an
   * upload without a capture is never hashed. Best-effort: a hash that fails
   * or throws costs the signature, never the upload.
   */
  cameraUploads?: {
    hash(uri: string): Promise<string | undefined>;
    keep(mediaId: string, sha256: string): void;
  };
}

/** The longest attempt session id an upload names (the web SDK's rule). */
export const UPLOAD_SESSION_MAX = 64;

/** The attempt session an upload names, when there is a usable one. */
function usableUploadSession(sessionId: VerificationApiOptions['sessionId']): string | null {
  let id: string | null | undefined;
  try {
    id = sessionId?.();
  } catch {
    // Best-effort: a session that cannot be read must never cost the upload.
    return null;
  }
  return id && id.length <= UPLOAD_SESSION_MAX ? id : null;
}

/** Appends the attempt session to an upload form, when there is a usable one. */
export function appendUploadSession(
  form: FormData,
  sessionId: VerificationApiOptions['sessionId'],
): void {
  const id = usableUploadSession(sessionId);
  if (id) form.append('sessionId', id);
}

/** The attempt session as a JSON body field, for the uploads that send JSON (a Sandbox sample). */
export function uploadSessionField(sessionId: VerificationApiOptions['sessionId']): { sessionId?: string } {
  const id = usableUploadSession(sessionId);
  return id ? { sessionId: id } : {};
}

/** The upload headers: the shared ones plus the device id, when known. */
export async function uploadHeaders(
  headers: Record<string, string>,
  deviceId: VerificationApiOptions['deviceId'],
): Promise<Record<string, string>> {
  // Best-effort by contract: a device id that cannot be read must never cost
  // the applicant their upload.
  const id = await deviceId?.().catch(() => undefined);
  return id ? { ...headers, 'X-Myaza-Device-Id': id } : headers;
}

export function createVerificationApi(baseUrl: string, apiKey: string, options: VerificationApiOptions = {}) {
  const base = `${baseUrl}/api/v1`;
  const headers = baseHeaders(apiKey);

  // Every response goes through here, so `onRefusal` sees every refusal.
  async function respond<T>(res: Response): Promise<T> {
    try {
      return await handleResponse<T>(res);
    } catch (err) {
      if (err instanceof VerificationApiError && options.onRefusal) {
        try {
          options.onRefusal(err);
        } catch {
          // A listener must never change what the caller receives.
        }
      }
      throw err;
    }
  }

  // A request that never got an answer (offline, DNS, a timeout) is recorded
  // for drop-off insights, then rethrown untouched. `quiet` leaves out the
  // background progress saves: one failing offline must not record an event
  // that asks for another save.
  async function send(url: string, init: RequestInit, quiet = false): Promise<Response> {
    try {
      return await fetch(url, init);
    } catch (err) {
      if (!quiet && isNetworkFailure(err)) recordJourneyEvent('network_error', networkErrorDetail(err));
      throw err;
    }
  }

  // JSON request to our own server (verify, status, config, health).
  async function request<T>(path: string, init: RequestInit = {}, quiet = false): Promise<T> {
    const res = await send(
      `${base}${path}`,
      {
        ...init,
        headers: {
          ...headers,
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...init.headers,
        },
      },
      quiet,
    );
    return respond<T>(res);
  }

  return {
    ...createContactEngineApi(base, headers, respond),
    /**
     * Single multipart upload: the local file is POSTed to our server, which
     * stores it and returns the `mediaId` referenced later by /verify.
     */
    async upload(file: UploadFile, type: MediaUploadType, opts: UploadOptions = {}): Promise<string> {
      // A Sandbox sample (lib/sampleDocuments.ts): nothing is sent, the
      // server stores its own copy and answers the mediaId, as for an upload.
      const sampleId = opts.sampleId ?? sampleIdOf(file.uri);
      if (sampleId) {
        const { mediaId } = await request<UploadResponse>('/upload/sample', {
          method: 'POST',
          body: JSON.stringify({ sampleId, type, ...uploadSessionField(options.sessionId) }),
          headers: await uploadHeaders({}, options.deviceId),
        });
        return mediaId;
      }
      const { maxBytes, capture } = opts;
      const mimeType = normalizeMimeType(file.type, type);
      const name = file.name ?? `${type}.${MIME_EXTENSIONS[mimeType]}`;
      const form = new FormData();

      // Read the local file (`file://…`) into a Blob and append THAT, not a
      // `{ uri, name, type }` object. Expo SDK 54+ installs a WinterCG `fetch`
      // whose multipart serializer (expo/src/winter/fetch/convertFormData) only
      // accepts string | Blob | { bytes() } and throws "Unsupported FormDataPart
      // implementation" on the classic RN `{ uri }` part. A Blob satisfies both
      // Expo-fetch and React Native's own networking. The Blob carries its own
      // content-type; pass the filename as the 3rd append arg.
      const blob = await uriToBlob(file.uri, mimeType);
      // Hard size ceiling (used for best-effort videos): reject locally rather than
      // wasting an upload the server will refuse. A 4xx VerificationApiError is terminal, so
      // withRetry won't retry it and the caller drops the media.
      if (maxBytes != null && blob.size > maxBytes) {
        throw new VerificationApiError(
          `File too large (${(blob.size / 1024 / 1024).toFixed(1)}MB > ${(maxBytes / 1024 / 1024).toFixed(0)}MB)`,
          413,
          'file_too_large',
        );
      }
      // The camera's own capture is hashed beside the upload, for its signature.
      const hashing = capture === 'camera' ? options.cameraUploads?.hash(file.uri).catch(() => undefined) : undefined;
      form.append('file', blob, name);
      form.append('type', type);
      // Camera or file, shown on the result. A server that predates it ignores it.
      if (capture) form.append('capture', capture);
      // Which camera took it (lib/capture-cameras.ts), only for a live capture.
      const camera = uploadCamera(type, opts);
      if (camera) form.append('camera', camera);
      // The original's own details (lib/file-metadata): best effort, bounded,
      // never a reason to fail the upload. A server that predates it ignores it.
      const details = await uploadFileMetadata({ uri: file.uri, type: mimeType, name: file.name }, type, opts);
      if (details) form.append('fileMetadata', JSON.stringify(details));
      // The attempt session, so the server can count a document's retries.
      appendUploadSession(form, options.sessionId);

      // Don't set Content-Type — the fetch impl adds the multipart boundary.
      // A stalled upload is given up after UPLOAD_TIMEOUT_MS, so the step says
      // it took too long (lib/uploadError.ts) instead of spinning for ever.
      const controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, UPLOAD_TIMEOUT_MS);
      try {
        const res = await send(`${base}/upload`, {
          method: 'POST',
          headers: await uploadHeaders(headers, options.deviceId),
          body: form,
          signal: controller.signal,
        });
        const { mediaId } = await respond<UploadResponse>(res);
        const sha256 = await hashing;
        if (sha256) {
          try {
            options.cameraUploads?.keep(mediaId, sha256);
          } catch {
            // A listener must never cost the upload.
          }
        }
        return mediaId;
      } catch (err) {
        if (!timedOut) throw err;
        // send() leaves an abort out of the journey; this one was a timeout.
        recordJourneyEvent('network_error', 'timeout');
        throw new UploadTimeoutError();
      } finally {
        clearTimeout(timer);
      }
    },

    /**
     * Save a signature drawn on screen. The server draws the image from the
     * strokes and stores it as a supporting document; returns its mediaId.
     */
    /** The server's Sandbox sample documents. Sandbox only: refused anywhere else. */
    async sampleDocuments(): Promise<SampleDocument[]> {
      const { samples } = await request<{ samples: SampleDocument[] }>('/sample-documents');
      // Loaded from the server this SDK talks to, as a dev tunnel needs.
      return samples.map((s) => ({ ...s, imageUrl: sampleImageOnServer(s.imageUrl, base) }));
    },

    /**
     * The published test IDs of one ID type, one per outcome, for the tester's
     * "Test data" picker (lib/testIds.ts). Sandbox and Development only: the
     * server answers 404 anywhere else.
     */
    async sandboxTestIds(country: string, idType: string): Promise<SandboxTestId[]> {
      const query = `country=${encodeURIComponent(country)}&idType=${encodeURIComponent(idType)}`;
      return sandboxTestIdsFrom(await request<unknown>(`/sandbox/test-ids?${query}`, {}, true));
    },

    /**
     * The published test numbers (for `country`, the phone field's dial-code
     * country) or test emails, one per delivery outcome, for the tester's
     * "Test data" picker (lib/testContacts.ts). Sandbox and Development only:
     * the server answers 404 anywhere else.
     */
    async sandboxTestContacts(channel: TestContactChannel, country?: string | null): Promise<TestContact[]> {
      const query = `channel=${encodeURIComponent(channel)}${country ? `&country=${encodeURIComponent(country)}` : ''}`;
      return testContactsFrom(await request<unknown>(`/sandbox/test-contacts?${query}`, {}, true), channel);
    },

    async uploadSignature(drawing: SignatureDrawing): Promise<string> {
      const { mediaId } = await request<{ mediaId: string }>('/upload/signature', {
        method: 'POST',
        body: JSON.stringify(compactDrawing(drawing)),
        headers: await uploadHeaders({}, options.deviceId),
      });
      return mediaId;
    },

    /**
     * Ask whether an uploaded document side will be readable: a face on the
     * printed photo, a barcode that decodes. Best-effort by contract at the
     * call site (lib/documentCaptureCheck runCaptureChecks): a failure or a
     * timeout reads as "no problem" and never blocks the flow.
     */
    async checkDocumentCapture(
      body: DocumentCaptureCheckRequest,
      signal?: AbortSignal,
    ): Promise<DocumentCaptureCheckResponse> {
      return request<DocumentCaptureCheckResponse>('/document-capture/check', {
        method: 'POST',
        body: JSON.stringify(body),
        ...(signal ? { signal } : {}),
      });
    },

    /**
     * Ask whether the face comparison can read the selfie just uploaded.
     * Best-effort by contract at the call site (screens/liveness/
     * useSelfieUpload): a failure or a timeout asks nothing and never blocks.
     */
    async checkSelfieCapture(
      body: SelfieCaptureCheckRequest,
      signal?: AbortSignal,
    ): Promise<SelfieCaptureCheckResponse> {
      return request<SelfieCaptureCheckResponse>('/selfie-capture/check', {
        method: 'POST',
        body: JSON.stringify(body),
        ...(signal ? { signal } : {}),
      });
    },

    /**
     * Whether this session must ask for biometric consent before its first
     * face capture (lib/biometricConsent). The raw answer: the caller reads it
     * defensively and treats any failure as "do not ask".
     */
    async biometricConsentCheck(body: BiometricConsentCheckRequest, signal?: AbortSignal): Promise<unknown> {
      return request<unknown>('/biometric-consent/check', {
        method: 'POST',
        body: JSON.stringify(body),
        ...(signal ? { signal } : {}),
      });
    },

    /** Record that the person agreed to the consent text they were shown. */
    async biometricConsentAgree(body: BiometricConsentAgreeRequest): Promise<unknown> {
      return request<unknown>('/biometric-consent/agree', { method: 'POST', body: JSON.stringify(body) });
    },

    async verify(body: VerifyRequest): Promise<VerifyResponse> {
      return request<VerifyResponse>('/verify', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },

    async status(verificationId: string): Promise<VerificationStatusResponse> {
      return request<VerificationStatusResponse>(`/status/${verificationId}`);
    },

    /**
     * Send a contact-verification OTP. Non-production environments never
     * deliver a real message — the code is all zeros of `codeLength`, so an
     * integrator can automate the flow for free.
     */
    async contactSend(body: {
      channel: 'email' | 'phone';
      destination: string;
      /** ISO-2 default country for national phone formats (the flow's country). */
      country?: string;
      /** Phone delivery channel preference (default sms). */
      via?: 'sms' | 'whatsapp';
      /** Org-configured code length (server clamps 4–8). */
      codeLength?: number;
      /** Org-configured attempt budget (server clamps 1–5). */
      maxAttempts?: number;
      /** The attempt, so the server reads these settings from its pinned workflow. */
      sessionId?: string;
      /** The WhatsApp opt-in the person gave on the phone step (phone only). */
      consent?: { whatsappOptIn: { noticeId: string; locale: string; shownAt: string; fallbackShown: boolean } };
    }): Promise<ContactSendResponse> {
      return request<ContactSendResponse>('/contact/send', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },

    /** Check a typed code. The returned `token` is a single-use proof that
     *  rides the /verify submission. */
    /**
     * Check the typed code. `sessionId` names the attempt, as the web SDK does,
     * so the server can charge the step when the check completes (and, on a
     * workflow that declines on the last attempt, decline the right session).
     */
    async contactCheck(body: {
      challengeId: string;
      code: string;
      sessionId?: string;
      country?: string;
    }): Promise<ContactCheckResponse> {
      return request<ContactCheckResponse>('/contact/check', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },

    /**
     * Report one failed liveness check, for a workflow's `maxLivenessAttempts`
     * (lib/liveness-attempts). Called once per failure, never retried. At the
     * limit the server declines the session: that arrives as a thrown
     * `session_declined` refusal, exactly as on the contact calls.
     */
    async livenessFailed(body: { sessionId?: string; country?: string }): Promise<LivenessFailedResult> {
      const res = await request<unknown>('/liveness/failed', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      return readLivenessFailed(res);
    },

    /**
     * The gestures Core picked for one liveness attempt, head directions or
     * classic, or null when it could not say (an older Core, or no answer):
     * the SDK then picks its own. Ask once per attempt; a retry asks again
     * (liveness/directionPlan.ts). The pool is sent only for classic, and only
     * when the integration narrowed it; the flash colour count only when the
     * check runs a flash. A flash-only check asks no gestures, so no count.
     */
    async livenessDirections(plan: PlanRequest): Promise<DirectionPlan | null> {
      try {
        const raw = await request<unknown>('/liveness/directions', {
          method: 'POST',
          body: JSON.stringify({
            ...(plan.set === 'none' ? {} : { count: plan.count }),
            set: plan.set,
            ...(plan.set === 'classic' && plan.pool && plan.pool.length > 0 ? { pool: plan.pool } : {}),
            ...(plan.flash != null ? { flash: plan.flash } : {}),
          }),
        });
        return parseDirectionPlan(raw, plan);
      } catch {
        return null;
      }
    },

    /** Whether the email has a saved address this flow could take. */
    async addressBookLookup(email: string, presence: boolean): Promise<AddressBookLookupResponse> {
      return request<AddressBookLookupResponse>('/address-book/lookup', {
        method: 'POST',
        body: JSON.stringify({ email, presence }),
      });
    },

    /** Send a code to the email the person signs in to Toden with. */
    async addressBookCode(email: string): Promise<AddressBookCodeResponse> {
      return request<AddressBookCodeResponse>('/address-book/code', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
    },

    /** Check the code: the person's saved addresses (street and area only) and
     *  a one-time grant the submission spends. */
    async addressBookAddresses(challengeId: string, code: string): Promise<AddressBookAddressesResponse> {
      return request<AddressBookAddressesResponse>('/address-book/addresses', {
        method: 'POST',
        body: JSON.stringify({ challengeId, code }),
      });
    },

    /**
     * A fresh Active-Authentication challenge for a chip read — the nonce the
     * chip signs to prove it is the original document rather than a copy of
     * one. It has to come from the SERVER: a nonce the client chose would let
     * a captured signature be replayed forever, which is the clone the check
     * exists to catch. Best-effort by contract at every call site — a chip
     * read without one is exactly the read we did before.
     */
    async nfcChallenge(): Promise<NfcChallengeResponse> {
      return request<NfcChallengeResponse>('/nfc/challenge', { method: 'POST' });
    },

    /**
     * A single-use Device Intelligence attestation challenge. Any failure
     * (404/503 included) means "skip attestation" — the caller treats it so.
     */
    async deviceChallenge(
      body: { platform: 'ios' | 'android'; keyId?: string },
      signal?: AbortSignal,
    ): Promise<DeviceChallengeResponse> {
      return request<DeviceChallengeResponse>('/device/challenge', {
        method: 'POST',
        body: JSON.stringify(body),
        ...(signal ? { signal } : {}),
      });
    },

    async config(signal?: AbortSignal): Promise<SdkConfigResponse> {
      return request<SdkConfigResponse>('/config', signal ? { signal } : {});
    },

    /**
     * Resolve a published workflow. Returns the flow's config plus the org's
     * ID-type allowlist and branding, so a `workflowId` mount needs no
     * subsequent `/config` call.
     */
    async workflow(workflowId: string, signal?: AbortSignal): Promise<WorkflowResolutionResponse> {
      return request<WorkflowResolutionResponse>(
        `/workflows/${encodeURIComponent(workflowId)}`,
        signal ? { signal } : {},
      );
    },

    /**
     * Begin (or resume) a verification ATTEMPT session. Best-effort by
     * contract: sessions power resumability, the dashboard's live attempt
     * view, and the registry check at selection — verifying is never
     * conditional on one existing.
     */
    async startSession(input: {
      externalUserId?: string;
      workflowId?: string;
      /** Persistent device id — the anonymous-mount resume fallback. */
      deviceRef?: string;
      /** The same device block the submission sends, so the dashboard's
       *  in-progress row shows the device and SDK from the moment the SDK
       *  loads rather than after the applicant finishes (2026-09-08). */
      device?: Record<string, unknown>;
      /** KYB without a workflow only: what the session verifies
       *  (config/business.ts businessSessionConfig). Never sent otherwise. */
      config?: Record<string, unknown>;
    }, extraHeaders: Record<string, string> = {}): Promise<SessionStartResponse> {
      // extraHeaders: the biometric user token of a face-scope mount
      // (services/mount-user-token.ts); none otherwise, so 4.4.0's request.
      return request<SessionStartResponse>('/session/start', {
        method: 'POST',
        body: JSON.stringify(input),
        ...(Object.keys(extraHeaders).length > 0 ? { headers: extraHeaders } : {}),
      });
    },

    /**
     * A submitted session, rebuilt server-side — the reconciled key-people
     * list the success screen polls. Same body a hosted link reads by token,
     * so mobile and hosted success screens cannot tell different stories
     * about one application.
     */
    async sessionSummary(sessionId: string): Promise<SessionSummaryResponse> {
      return request<SessionSummaryResponse>(`/session/${sessionId}/summary`);
    },

    /**
     * Save where the user has got to. Losing a save costs some re-typing on
     * resume and must never interrupt them now — callers swallow failures.
     */
    async saveProgress(sessionId: string, progress: unknown): Promise<void> {
      await request(
        `/session/${encodeURIComponent(sessionId)}/progress`,
        {
          method: 'PUT',
          body: JSON.stringify(progress),
        },
        true,
      );
    },

    /**
     * A restored upload's picture, for its tile on a resumed session
     * (lib/restoredMedia.ts). The server serves only the document kinds the
     * session's saved progress names, and answers 404 to anything else.
     * Fetched with the bearer and handed back as a data URI, because an
     * <Image> given `source.headers` drops them on Android (lib/authed-image).
     * A PDF is drawn as the PDF page, so its bytes are not encoded. Quiet, and
     * never through onRefusal: a preview that cannot load must never stop the
     * flow. The server sends a JPEG of at most 640px (never the original, never
     * a PDF), and only to the device that started the session: the device
     * reference the session start sent rides as `X-Myaza-Device-Id`.
     */
    async sessionMediaPreview(sessionId: string, mediaId: string): Promise<SessionMediaPreview> {
      const device = await persistentDeviceId();
      const res = await send(
        `${base}/session/${encodeURIComponent(sessionId)}/media/${encodeURIComponent(mediaId)}`,
        { headers: { ...headers, ...(device ? { 'X-Myaza-Device-Id': device } : {}) } },
        true,
      );
      if (!res.ok) throw new VerificationApiError(`Preview unavailable (${res.status})`, res.status);
      const mime = (res.headers.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
      if (mime === 'application/pdf') return { uri: '', isPdf: true };
      if (!mime.startsWith('image/')) throw new VerificationApiError('Preview unavailable', res.status);
      const bytes = new Uint8Array(await res.arrayBuffer());
      return { uri: `data:${mime};base64,${bytesToBase64(bytes)}`, isPdf: false };
    },

    /**
     * Find a business by name. FREE — no provider charge here or upstream, so
     * the applicant may look as many times as they need. Throws on a provider
     * failure so the caller can show "unavailable" rather than an empty list,
     * which would read as "this business is not registered".
     */
    async businessSearch(params: BusinessSearchParams): Promise<BusinessSearchResponse> {
      // The attempt session rides along (config/businessSearch.ts): registers
      // that charge per search scope the charge to it.
      return request<BusinessSearchResponse>(`/business/search?${businessSearchQuery(params)}`);
    },

    /** The banks the bank account step offers in a country, with the code to send, and the fields its banks check. */
    async bankAccountBanks(
      country: string,
      holder: 'person' | 'business',
    ): Promise<{ country: string; banks: Array<import('../config/bankAccount').Bank>; fields?: import('../config/bankAccount').BankAccountField[] }> {
      return request(`/bank-account/banks?country=${encodeURIComponent(country)}&holder=${holder}`);
    },

    /** Registry regions for a country. Empty when it has a single register. */
    async businessRegions(country: string): Promise<BusinessRegionsResponse> {
      return request<BusinessRegionsResponse>(
        `/business/regions?country=${encodeURIComponent(country)}`,
      );
    },

    /** The register country's company types, in their own names. Empty when none are known. */
    async businessCompanyTypes(country: string): Promise<BusinessCompanyTypesResponse> {
      return request<BusinessCompanyTypesResponse>(
        `/business/company-types?country=${encodeURIComponent(country)}`,
      );
    },

    /**
     * The PAID registry check for the company the applicant identified, run at
     * selection so the register's key people come back BEFORE the form asks
     * for them. Never fails the flow: a short balance, unconfigured pricing or
     * a spent lookup budget returns `checked: false` and the lookup happens at
     * submit as before.
     */
    async businessSelect(body: {
      sessionId: string;
      country: string;
      subdivisionCode?: string;
      product?: string;
      registrationNumber: string;
      registrationName?: string;
      sandboxOutcome?: string;
    }): Promise<BusinessSelectResponse> {
      return request<BusinessSelectResponse>('/business/select', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },

    /**
     * Read an uploaded company document for the people it names, so the
     * key-people step opens with them filled in. Never blocks the flow:
     * `read: false` (with a reason) is a normal answer the caller ignores.
     */
    async businessDocumentPeople(body: {
      sessionId: string;
      mediaId: string;
      group?: string;
      type?: string;
      country: string;
      registrationNumber?: string;
      registrationName?: string;
    }): Promise<{ read: boolean; reason?: string; documentType?: string; people?: RegistryOfficer[] }> {
      return request('/business/documents/people', { method: 'POST', body: JSON.stringify(body) });
    },

    /**
     * Forward address search for the address step's search box.
     *
     * EXPLICIT SUBMIT ONLY — never call this per keystroke. The server's map
     * source forbids autocomplete, and the request budget has to be spent on
     * the query the person actually meant rather than on every prefix of it.
     */
    async addressSearch(
      query: string,
      country?: string | null,
    ): Promise<{ results: AddressSearchHit[] }> {
      const qs = new URLSearchParams({ q: query });
      if (country) qs.set('country', country);
      return request<{ results: AddressSearchHit[] }>(`/address/search?${qs.toString()}`);
    },

    /**
     * The framed Street View entrance, as an image SOURCE the review card can
     * hand straight to <Image>.
     *
     * The browser key never reaches this SDK (the framed page holds it), so
     * the picture comes through the server, which does. Returned as a URL plus
     * the auth header rather than fetched bytes: React Native's Image carries
     * headers itself, which keeps Blob, FileReader and base64 out of a path
     * that only has to draw a thumbnail. Mirrors the web SDK's
     * addressStreetViewPreview, which returns a Blob because a browser <img>
     * cannot send an Authorization header.
     */
    /**
     * The pinned location as a PICTURE, for the review card.
     *
     * A confirmation screen wants a photograph of the place, not a second
     * instrument: a live map there invites a drag that goes nowhere and
     * carries the vendor's own controls over the SDK's chrome. Same shape as
     * the Street View source above, and the same reason for it: the key lives
     * on the server. lib/authed-image fetches it with the header — an <Image>
     * given `source.headers` drops them on Android.
     */
    staticMapSource(view: {
      lat: number;
      lng: number;
      zoom?: number;
      width?: number;
      height?: number;
    }): { uri: string; headers: Record<string, string> } {
      const qs = new URLSearchParams({
        lat: String(view.lat),
        lng: String(view.lng),
        zoom: String(view.zoom ?? 16),
        width: String(Math.round(view.width ?? 640)),
        height: String(Math.round(view.height ?? 360)),
      });
      return { uri: `${base}/address/static-map?${qs.toString()}`, headers };
    },

    streetViewPreviewSource(frame: {
      panoId: string;
      heading: number;
      pitch: number;
      fov: number;
    }): { uri: string; headers: Record<string, string> } {
      const qs = new URLSearchParams({
        panoId: frame.panoId,
        heading: String(frame.heading),
        pitch: String(frame.pitch),
        fov: String(frame.fov),
      });
      return {
        uri: `${base}/address/street-view-preview?${qs.toString()}`,
        headers,
      };
    },

    /** The street line for a pin, for the summary card after a locate or a
     *  drag. Display only — it never decides anything. */
    async addressReverse(lat: number, lng: number): Promise<AddressReverseResult> {
      const qs = new URLSearchParams({ lat: String(lat), lng: String(lng) });
      return request<AddressReverseResult>(`/address/reverse?${qs.toString()}`);
    },

    /**
     * Places-backed as-you-type suggestions.
     *
     * `session` is ONE token per typing session: it is the billing unit, so
     * Google bills per session rather than per keystroke. Mint it when the
     * search screen opens, reuse it for every keystroke, and mint a fresh one
     * after a details call — that call closes the session.
     */
    async addressAutocomplete(
      query: string,
      session: string,
      country?: string | null,
      near?: { lat: number; lng: number } | null,
    ): Promise<{ suggestions: PlaceSuggestion[] }> {
      const qs = new URLSearchParams({ q: query, session });
      if (country) qs.set('country', country);
      // The device fix, a RANKING bias so nearby streets come first: without
      // it "Awolowo Road" in Calabar ranks against every Awolowo Road in the
      // country. Mirrors the web SDK's api.addressAutocomplete.
      if (near) {
        qs.set('lat', String(near.lat));
        qs.set('lng', String(near.lng));
      }
      return request<{ suggestions: PlaceSuggestion[] }>(`/address/autocomplete?${qs.toString()}`);
    },

    /** Resolve a picked suggestion to coordinates + structured pieces. */
    async addressPlace(placeId: string, session: string): Promise<{ place: ResolvedPlace }> {
      const qs = new URLSearchParams({ session });
      return request<{ place: ResolvedPlace }>(
        `/address/place/${encodeURIComponent(placeId)}?${qs.toString()}`,
      );
    },

    async health(): Promise<HealthResponse> {
      // Public endpoint — no auth needed, but the shared headers are harmless.
      return request<HealthResponse>('/health');
    },
  };
}

export type VerificationApi = ReturnType<typeof createVerificationApi>;

