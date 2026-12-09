// ===========================================================================
// Capture & encoding settings — compression strategy
// ===========================================================================
//
// Mirrors the web SDK's `lib/capture-settings.ts` and the Flutter SDK's
// `CaptureConfig`. Effort is scaled to how much quality each artifact needs:
//
//   • VIDEO (liveness + document)  — AGGRESSIVE: low res + low frame rate +
//       a ~500 kbps bitrate cap. A few seconds stays well under the size target.
//   • SELFIE still image           — MODERATE: 640×480, JPEG quality 0.8.
//   • DOCUMENT still image         — CONSERVATIVE (OCR-critical): captured at a
//       higher resolution, JPEG quality 0.95 written once, never downscaled
//       below 1080 px (lib/documentStill.ts).
// ===========================================================================

import type { VideoTranscodeStep } from '../lib/videoShrink';

// --- Liveness / selfie camera (video is recorded from this stream) ---------
export const CAPTURE_WIDTH = 640;
export const CAPTURE_HEIGHT = 480;

// --- Document camera (higher res so the OCR still stays readable) ----------
export const DOCUMENT_CAPTURE_WIDTH = 1920;
export const DOCUMENT_CAPTURE_HEIGHT = 1080;

// --- Frame rate (applies to every recorded stream) -------------------------
export const CAPTURE_FRAMERATE = 15;
export const CAPTURE_FRAMERATE_MAX = 20;

// --- Video size strategy (liveness + document) -----------------------------
// These videos are EVIDENCE ONLY — they're not compared against anything and may
// never be looked at, so we optimise purely for small file size (low res + low
// frame rate + low bitrate). Each clip is brought under VIDEO_TARGET_BYTES (5 MB)
// when it can be, and never sent over MAX_VIDEO_BYTES, Core's own upload limit
// (lib/videoShrink.ts). The recorder also stops at MAX_VIDEO_DURATION_MS.
export const LIVENESS_VIDEO_BITRATE = 350_000; // 350 kbps
export const DOCUMENT_VIDEO_BITRATE = 350_000; // 350 kbps

/** Recorded video resolution — small (360p-ish). Quality is irrelevant here. */
export const VIDEO_CAPTURE_RESOLUTION = { width: 360, height: 640 } as const;

// NOTE: VisionCamera v5 does NOT honour targetBitRate / targetResolution for
// recordings on iOS — the whole session uses ONE camera format, driven by the
// document photo output's `quality` prioritisation (4K, for OCR), so the raw clip
// is huge (a 6s capture was ~35 MB). We therefore TRANSCODE every recorded clip
// over VIDEO_TARGET_BYTES down with react-native-compressor before upload (see services/mediaCompress
// `compressVideo`) — the real file-size lever. The raw recording is duration-capped
// only to bound the temp file we hand to the transcoder.
// 30 s, not the 12 s it was (2026-11-19): head directions, then the flash and
// the pause before the selfie, run past 12 s (a real iPhone run's last turn
// passed at 12.6 s), and a 12 s cap cut the recording off before the end of
// what Core reads. Still only a ceiling on a stuck recording; the first
// transcode step keeps 30 s near 2.7 MB.
export const MAX_VIDEO_DURATION_MS = 30_000; // bounds the raw 4K temp file

/**
 * The transcode steps, tried in turn until a clip is under VIDEO_TARGET_BYTES
 * (lib/videoShrink.ts). The first keeps 30 s near 2.7 MB with its sound; the
 * last leaves the sound out, because a clip without sound is still the
 * recording Core checks, and no clip at all sends a passed verification to
 * review.
 */
export const VIDEO_TRANSCODE_STEPS: readonly VideoTranscodeStep[] = [
  { maxSize: 640, bitrate: 600_000, stripAudio: false },
  { maxSize: 480, bitrate: 400_000, stripAudio: false },
  { maxSize: 360, bitrate: 250_000, stripAudio: true },
];

/** A clip is brought under this when it can be: quick to send over a phone hotspot. */
export const VIDEO_TARGET_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Hard upload ceiling: Core's POST /api/kyc/upload refuses a file over 25 MB.
 * A clip no step could bring under the target is still sent when it fits this.
 */
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB

/** A file smaller than this is no recording to Core (its MIN_RECORDING_BYTES). */
export const MIN_VIDEO_BYTES = 10_000;

/**
 * How long all the transcodes of one clip may take together. The native
 * transcoder has no time limit of its own, and the liveness step waits for its
 * clip, so a transcode that never finishes must not hold the person there.
 */
export const VIDEO_SHRINK_BUDGET_MS = 45_000;

/** Pause before the liveness selfie shutter so the user steadies after the final
 *  gesture (a head turn leaves them mid-motion) → a sharper, non-blurred selfie. */
export const SELFIE_SETTLE_MS = 1500;

// --- Still-image JPEG quality (0–1) ----------------------------------------
export const SELFIE_IMAGE_QUALITY = 0.8; // moderate
export const DOCUMENT_IMAGE_QUALITY = 0.95; // conservative — keep text and barcode bars sharp

/** Document stills are never scaled narrower than this (OCR-critical). */
export const DOCUMENT_MIN_WIDTH = 1080;
/**
 * Upper bound for document stills, the web SDK's: above what most crops of a
 * phone photo give, so a card's barcode keeps its bars; it bounds a photo
 * picked from the device, which can be many times larger.
 */
export const DOCUMENT_MAX_DIMENSION = 2600;
