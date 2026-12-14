// Which camera took each capture, sent to the server as the upload's `camera`
// field, and the face camera block on `metadata.device.integrity.camera`.
// Names come from lib/camera-choice.ts (cameraWireName), normalised by
// lib/camera-name.ts. Mirrors the web SDK's lib/capture-cameras.ts and
// Flutter's config/capture_cameras.dart.
//
// Kept by role, never as "the last camera": a document's photo must not take
// the selfie camera's name. Two roles:
//   face      the front camera (selfie, liveness recording and depth map, the
//             silent frames, which this SDK takes from the front camera);
//   document  the document camera (ID sides and their recordings, proof of
//             address, address, supporting and company document photos).
// An upload from a file, a signature or a Sandbox sample has no camera, so it
// never carries one.

import type { MediaUploadType, UploadOptions } from '../services/api-types';
import { normaliseCameraName } from './camera-name';

export type CameraRole = 'face' | 'document';

const opened: Partial<Record<CameraRole, string>> = {};

/** Notes the camera opened for a role, by its name. No usable name clears the role. */
export function noteCameraOpened(role: CameraRole, name: string | null | undefined): void {
  const clean = normaliseCameraName(name);
  if (clean) opened[role] = clean;
  else delete opened[role];
}

/** The name of the camera last opened for a role in this session, if known. */
export function cameraOpenedFor(role: CameraRole): string | undefined {
  return opened[role];
}

/**
 * PURE. Which camera took an upload of this type, by role, or null when it
 * came from no camera: a Sandbox sample, a file the person picked, or a type
 * the SDK never captures live unless it says so (`capture: 'camera'`).
 */
export function uploadCameraRole(type: MediaUploadType, opts: Pick<UploadOptions, 'capture' | 'sampleId'> = {}): CameraRole | null {
  if (opts.sampleId || opts.capture === 'upload') return null;
  if (type === 'selfie' || type === 'liveness_video' || type === 'liveness_depth' || type === 'silent_capture') return 'face';
  if (type === 'document_front_video' || type === 'document_back_video') return 'document';
  return opts.capture === 'camera' ? 'document' : null;
}

/** The camera name an upload carries: the caller's own, else its role's; undefined when none applies or none is known. */
export function uploadCamera(type: MediaUploadType, opts: UploadOptions = {}): string | undefined {
  const role = uploadCameraRole(type, opts);
  if (!role) return undefined;
  return normaliseCameraName(opts.camera) ?? cameraOpenedFor(role);
}

/**
 * The face camera as `metadata.device.integrity.camera` carries it from a
 * phone. `label` is the camera USED: the device the face check's camera view
 * opened. `expected` is the camera a genuine capture is expected to come from:
 * the phone's own camera on the side the face check asks for (the front one).
 * Never `suspect`: this SDK has no virtual-camera heuristics, and the server
 * reads a missing `suspect` as no claim, where `false` would read as a clean
 * camera. Null when neither is known.
 */
export interface FaceCameraIntegrity {
  signals: string[];
  label?: string;
  expected?: string;
}

/** PURE. The face camera block, or null when no name is known. */
export function faceCameraIntegrity(used: string | null | undefined, expected: string | null | undefined): FaceCameraIntegrity | null {
  const label = normaliseCameraName(used);
  const own = normaliseCameraName(expected);
  if (!label && !own) return null;
  return { signals: [], ...(label ? { label } : {}), ...(own ? { expected: own } : {}) };
}

/** Forgets every camera (a new session). */
export function resetCaptureCameras(): void {
  delete opened.face;
  delete opened.document;
}
