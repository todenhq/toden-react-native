// The document camera's "Select camera" list, and the camera the person chose.
//
// A phone offers several cameras: the main back one, the ultra wide and
// telephoto lenses, the virtual ones that switch between them (dual, triple),
// and the front one. The SDK opens a back camera with a torch
// (viewfinder/useBackCamera.ts); the person may want another, e.g. when the
// main lens cannot focus close enough on a small card. These name each camera
// in words and remember the pick for the rest of the app's session, so the
// back side and a later document open the same camera. Mirrors the web SDK's
// lib/camera-choice.ts and Flutter's config/camera_choice.dart.

import { CAPTURE_FIXED_TEXTS } from '../i18n/fixed/capture';
import { normaliseCameraName } from './camera-name';

/** The parts of a VisionCamera device the list reads. */
export interface ChoosableCamera {
  id: string;
  /** 'front' | 'back' | 'external' | 'unspecified' */
  position: string;
  /** VisionCamera's DeviceType: 'wide-angle', 'ultra-wide-angle', 'dual', ... */
  type: string;
  /** The system's own name for it: the wire name on iOS, and an external camera's name everywhere. */
  localizedName?: string;
}

/** One row of the camera list. */
export interface CameraOption {
  id: string;
  label: string;
}

type TextFn = (key: string, vars?: Record<string, string | number>) => string;

/** Sensors that give depth, not a picture to photograph a document with. */
const DEPTH_TYPES = new Set(['lidar-depth', 'time-of-flight-depth', 'true-depth']);

/** Back lenses in the order a person would look for them: the main one first. */
const BACK_ORDER = ['wide-angle', 'dual-wide', 'dual', 'triple', 'quad', 'ultra-wide-angle', 'telephoto'];

/** The text key naming each back camera type. */
const BACK_KEYS: Record<string, string> = {
  'wide-angle': 'general.camera.back',
  'ultra-wide-angle': 'general.camera.backUltraWide',
  telephoto: 'general.camera.backTelephoto',
  dual: 'general.camera.backDual',
  'dual-wide': 'general.camera.backDualWide',
  triple: 'general.camera.backTriple',
  quad: 'general.camera.backQuad',
};

function rank(device: ChoosableCamera): number {
  if (device.position === 'back') {
    const at = BACK_ORDER.indexOf(device.type);
    return at < 0 ? BACK_ORDER.length : at;
  }
  if (device.position === 'front') return 200;
  return 100; // external and unspecified, between the back and the front
}

/** PURE. A camera's name in words, before any numbering. */
export function cameraLabel(device: ChoosableCamera, t: TextFn): string {
  if (device.position === 'back') return t(BACK_KEYS[device.type] ?? 'general.camera.back');
  if (device.position === 'front') return t('general.camera.front');
  const own = device.localizedName?.trim();
  return own || t('general.camera.external');
}

/** English words for the wire: the catalogue's own English, so a name reads as the list shows it in English. */
const englishText: TextFn = (key) => CAPTURE_FIXED_TEXTS[key] ?? key;

/**
 * PURE. A camera's name as sent to the server (an upload's `camera`, the
 * face camera on `integrity.camera`), normalised (lib/camera-name.ts). Where
 * the system names its cameras (`systemNamed`, iOS: AVCaptureDevice's
 * localizedName, "Back Triple Camera", "Front Camera"), that name is sent as
 * the device gives it, casing kept. Elsewhere (Android, where CameraX names no
 * camera and VisionCamera's name is its own invention) the list's words in
 * English whatever the screen's language, since this is data, not copy; an
 * external camera's own system name is used there too. Null for no camera.
 */
export function cameraWireName(device: ChoosableCamera | null | undefined, systemNamed = false): string | null {
  if (!device) return null;
  const own = systemNamed ? normaliseCameraName(device.localizedName) : null;
  return own ?? normaliseCameraName(cameraLabel(device, englishText));
}

/**
 * PURE. The cameras worth offering, named and in order: back lenses first
 * (the main one leading), then any external camera, then the front. A depth
 * sensor is left out where its side has a camera of its own. Two cameras
 * that would read the same ("Back camera") are numbered ("Back camera 1",
 * "Back camera 2"), as an Android phone that reports no lens types lists them.
 */
export function cameraOptions(devices: readonly ChoosableCamera[], t: TextFn): CameraOption[] {
  const usable = devices.filter(
    (d) => !DEPTH_TYPES.has(d.type) || !devices.some((o) => o !== d && o.position === d.position && !DEPTH_TYPES.has(o.type)),
  );
  const ordered = usable
    .map((device, i) => ({ device, i }))
    .sort((a, b) => rank(a.device) - rank(b.device) || a.i - b.i)
    .map(({ device }) => ({ id: device.id, label: cameraLabel(device, t) }));
  const counts = new Map<string, number>();
  for (const o of ordered) counts.set(o.label, (counts.get(o.label) ?? 0) + 1);
  const seen = new Map<string, number>();
  return ordered.map((o) => {
    if ((counts.get(o.label) ?? 0) < 2) return o;
    const n = (seen.get(o.label) ?? 0) + 1;
    seen.set(o.label, n);
    return { id: o.id, label: t('general.camera.numberedKind', { camera: o.label, n }) };
  });
}

/** PURE. Whether the person has a real choice: two cameras or more. */
export function offersCameraChoice(options: readonly CameraOption[]): boolean {
  return options.length > 1;
}

/**
 * PURE. The camera to open: the one chosen, while it is still offered, else
 * the SDK's own pick.
 */
export function cameraToOpen<T extends ChoosableCamera>(
  devices: readonly T[],
  chosenId: string | null,
  fallback: T | undefined,
): T | undefined {
  return (chosenId ? devices.find((d) => d.id === chosenId) : undefined) ?? fallback;
}

let chosen: string | null = null;

/** The camera chosen earlier in this app session, if any. */
export function chosenCameraId(): string | null {
  return chosen;
}

/** Remembers the person's pick for the rest of the session. */
export function rememberCamera(id: string | null): void {
  chosen = id;
}
