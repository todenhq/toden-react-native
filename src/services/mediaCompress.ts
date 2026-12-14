import * as ImageManipulator from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { Video } from 'react-native-compressor';

import {
  DOCUMENT_IMAGE_QUALITY,
  MAX_VIDEO_BYTES,
  MIN_VIDEO_BYTES,
  SELFIE_IMAGE_QUALITY,
  VIDEO_SHRINK_BUDGET_MS,
  VIDEO_TARGET_BYTES,
  VIDEO_TRANSCODE_STEPS,
} from '../config/captureSettings';
import { serialQueue, shrinkVideo, type VideoTranscodeStep } from '../lib/videoShrink';
import type { PhotoPreparers } from './pickedPhoto';
import { readFileMetadata, rememberFileMetadata } from '../lib/file-metadata';
import { cardCropRect, cornerCropRect, guideCropRect, type CropRect } from './cardCrop';
import { selfieFrameInStill, selfieOutputWidth, type StillFace } from '../lib/selfie-pick';
import type { DocumentQuad } from '../capture/documentCorners';
import { documentStillPlan, resizeToLimit } from '../lib/documentStill';

export type { CropRect } from './cardCrop';

/**
 * The file to upload for a recorded clip, or null when none fits Core's upload
 * limit (lib/videoShrink.ts decides). VisionCamera v5 records at the document
 * camera's 4K session format on iOS and ignores the bitrate/resolution hints,
 * so the raw file is far too large to send; a clip already small enough (an
 * Android recording usually is) is sent as it is, without a transcode.
 *
 * It used to retry only a transcode that threw: one that succeeded but stayed
 * over the limit was sent, refused by the size check before upload, and the
 * clip dropped with no smaller try. A transcode that never finished held the
 * liveness step with it.
 */
export async function compressVideo(uri: string): Promise<string | null> {
  try {
    const shrunk = await shrinkVideo(
      uri,
      { sizeOf: fileSizeOrNull, transcode: transcodeOnce, discard: deleteQuietly, now: Date.now },
      {
        targetBytes: VIDEO_TARGET_BYTES,
        maxBytes: MAX_VIDEO_BYTES,
        minBytes: MIN_VIDEO_BYTES,
        steps: VIDEO_TRANSCODE_STEPS,
        budgetMs: VIDEO_SHRINK_BUDGET_MS,
      },
    );
    return shrunk?.uri ?? null;
  } catch {
    return null;
  }
}

/** One transcode at a time across every clip (lib/videoShrink.ts serialQueue). */
const transcodeQueue = serialQueue();

/** How long a cancelled transcode is given to stop before the next one starts. */
const CANCEL_SETTLE_MS = 3000;

/**
 * One transcode, given up on after [timeoutMs]: the native transcoder has no
 * time limit, so a stuck one is cancelled and the next step tried.
 */
function transcodeOnce(uri: string, step: VideoTranscodeStep, timeoutMs: number): Promise<string> {
  return transcodeQueue(async () => {
    let cancellationId: string | null = null;
    const work = Video.compress(uri, {
      compressionMethod: 'manual',
      maxSize: step.maxSize,
      bitrate: step.bitrate,
      stripAudio: step.stripAudio,
      getCancellationId: (id) => {
        cancellationId = id;
      },
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => resolve('timeout'), timeoutMs);
    });
    try {
      const out = await Promise.race([work, timedOut]);
      if (out === 'timeout') {
        if (cancellationId) Video.cancelCompression(cancellationId);
        await Promise.race([work.catch(() => undefined), delay(CANCEL_SETTLE_MS)]);
        throw new Error('transcode timed out');
      }
      return out.startsWith('file://') ? out : `file://${out}`;
    } finally {
      if (timer) clearTimeout(timer);
    }
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fileSizeOrNull(uri: string): number | null {
  try {
    const file = new File(uri);
    return file.exists ? file.size : null;
  } catch {
    return null;
  }
}

function deleteQuietly(uri: string): void {
  try {
    new File(uri).delete();
  } catch {
    /* a temp file left behind is cleared with the cache */
  }
}

// Post-capture still-image compression — the RN mirror of the Flutter SDK's
// media_compress_service.dart (and the web SDK's useImageCompress). Effort scales
// to need:
//   • DOCUMENT — conservative (OCR and barcode critical): JPEG q0.95 written
//     once, only downscaled when the longest edge exceeds
//     DOCUMENT_MAX_DIMENSION (lib/documentStill.ts).
//   • SELFIE   — moderate: JPEG q0.8, capped to ~1280 px.
// Runs natively via expo-image-manipulator (off the JS thread).

/**
 * The image's TRUE pixel dimensions.
 *
 * Measured through expo-image-manipulator — the same native module that does
 * the cropping — because the two must agree, and they did not.
 *
 * This used `Image.getSize`, which on Android reports DP (pixels ÷ display
 * density), while ImageManipulator crops in real pixels. On a density-2 phone
 * a 3048x4064 photo measured 1524x2032, so a crop rect computed as "centred"
 * was applied at half scale and landed in the UPPER-LEFT QUADRANT of the real
 * image. Every Android document capture cropped the wrong region — the card
 * the applicant framed was simply not in the stored photo. iOS was unaffected
 * (getSize returns pixels there), which is how an iPhone-led test history
 * never saw it. Found on a TECNO KM5 (density 320 → scale 2.0), 2026-09-20:
 * reported 1524x2032 against a true 3048x4064, a factor of exactly 2.
 *
 * Correcting by `PixelRatio.get()` would also work on today's devices, but it
 * re-states the cropper's units somewhere else and leaves the same class of
 * bug one refactor away. Asking the cropper itself cannot drift from it.
 */
export async function imageSize(uri: string): Promise<{ width: number; height: number }> {
  const ref = await ImageManipulator.ImageManipulator.manipulate(uri).renderAsync();
  return { width: ref.width, height: ref.height };
}

/**
 * Crop [uri] to [rect] (source-image pixels) and return a new JPEG URI — the RN
 * mirror of the Flutter SDK's `cropAndCompress` / `cropCardRegion`. This is the
 * document photo's ONE lossy write (lib/documentStill.ts): the crop is brought
 * inside the size limit in the same pass, so `compressDocumentImage` has
 * nothing left to do to it.
 */
export async function cropImage(uri: string, rect: CropRect): Promise<string> {
  const crop = { originX: Math.round(rect.originX), originY: Math.round(rect.originY), width: Math.round(rect.width), height: Math.round(rect.height) };
  const resize = resizeToLimit(crop);
  const result = await ImageManipulator.manipulateAsync(
    uri,
    resize ? [{ crop }, { resize }] : [{ crop }],
    { compress: DOCUMENT_IMAGE_QUALITY, format: ImageManipulator.SaveFormat.JPEG },
  );
  return result.uri;
}

/**
 * Crop a live-camera capture to the card-guide rectangle painted over the
 * viewfinder — the RN mirror of the Flutter SDK's `cropCardRegion`.
 *
 * The CameraViewfinder shows the preview `BoxFit.cover` inside a fixed 3:4 box,
 * with the guide centred at 88% width and `aspect` height (mirrors the SVG
 * overlay). So the crop is computed purely from the photo's pixel size + those
 * fractions — no absolute viewfinder size needed:
 *   1. the 3:4 box shows a centred 3:4 slice of the photo (cover),
 *   2. the guide is a sub-rect of that slice (88% wide, `aspect` ratio, centred).
 */
/**
 * Crop a live-camera capture to the card-guide rectangle painted over the
 * viewfinder — the RN mirror of the Flutter SDK's `cropCardRegion`. The
 * CameraViewfinder shows the preview `BoxFit.cover` in a fixed 3:4 box with the
 * guide centred at 88% width and `aspect` height (mirrors the SVG overlay).
 */
export async function cropCardRegion(
  uri: string,
  aspect: number,
  /** Aspect of the box the preview actually rendered in (width ÷ height). */
  viewAr?: number,
): Promise<string> {
  const { width, height } = await imageSize(uri);
  return cropImage(uri, cardCropRect(width, height, aspect, viewAr));
}

/**
 * Crop a live-camera capture to the document's DETECTED corners, with the
 * corner-gate bleed past each one, so a passport's MRZ is never cut off by the
 * crop. Used whenever the corner gate passed; the guide crop above is only the
 * fallback for a build that cannot detect corners.
 */
export async function cropToDocumentCorners(
  uri: string,
  quad: DocumentQuad,
  /** Upright frame width ÷ height the quad was measured in, when known. */
  frameAspect: number | null,
): Promise<string> {
  const { width, height } = await imageSize(uri);
  const rect = cornerCropRect(width, height, quad, frameAspect ?? width / height);
  if (rect.width < 2 || rect.height < 2) return uri;
  return cropImage(uri, rect);
}

/** Crop a live-camera capture to an upright guide drawn at `guide` (shares of the preview box). */
export async function cropGuideRegion(
  uri: string,
  viewAr: number,
  guide: { x: number; y: number; width: number; height: number },
): Promise<string> {
  const { width, height } = await imageSize(uri);
  return cropImage(uri, guideCropRect(width, height, viewAr, guide));
}

/** Turn an image clockwise by `degrees` (a multiple of 90). Returns a new file URI. */
export async function rotateImage(uri: string, degrees: number): Promise<string> {
  const result = await ImageManipulator.manipulateAsync(uri, [{ rotate: degrees }], {
    compress: 0.95,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  return result.uri;
}

/**
 * Finish a document still for upload. A crop this SDK just wrote (`fromCrop`)
 * that is inside the size limit comes back as it is, so the photo is compressed
 * once. Anything else (a photo picked from the device, a crop that failed) is
 * resized when too large and encoded here, which also drops whatever the
 * original file carried besides the picture. Returns the file to upload.
 */
export async function compressDocumentImage(uri: string, options: { fromCrop?: boolean } = {}): Promise<string> {
  let size: { width: number; height: number } | null = null;
  try {
    size = await imageSize(uri);
  } catch {
    /* size unknown — recompress without resizing */
  }
  const plan = documentStillPlan(size, options.fromCrop === true);
  if (!plan.encode) return uri;
  const actions: ImageManipulator.Action[] = plan.resize ? [{ resize: plan.resize }] : [];
  const result = await ImageManipulator.manipulateAsync(uri, actions, {
    compress: DOCUMENT_IMAGE_QUALITY,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  return result.uri;
}

/** A local file's size in bytes, or null when it cannot be read. */
export function fileSizeOf(uri: string): number | null {
  return new File(uri).size;
}

/** How a picked photo is made fit to upload (services/pickedPhoto). */
export const documentPhotoPreparers: PhotoPreparers = {
  compress: compressDocumentImage,
  sizeOf: fileSizeOf,
  // The original's own details, read while it is shrunk, kept with the file sent.
  keepDetails: (photo, sentUri) => {
    const details = readFileMetadata({ uri: photo.uri, mimeType: photo.mimeType, size: photo.fileSize, name: photo.fileName, exif: photo.exif });
    void sentUri.then((uri) => rememberFileMetadata(uri, details));
  },
};

/** Compress a selfie still (moderate). Returns a new file URI. */
/**
 * The selfie cut to the standard frame (lib/selfie-pick.ts): 3:4, the face
 * 42% of the width, at most 720px wide and never enlarged, as a JPEG at the
 * selfie quality. Null when the face is unknown or too small for the frame:
 * the caller keeps the whole still (compressSelfieImage).
 */
export async function cutSelfie(uri: string, face: StillFace | null): Promise<string | null> {
  if (!face) return null;
  const { width, height } = await imageSize(uri);
  const rect = selfieFrameInStill(face, width, height);
  if (!rect) return null;
  const result = await ImageManipulator.manipulateAsync(
    uri,
    [
      { crop: { originX: rect.x, originY: rect.y, width: rect.width, height: rect.height } },
      { resize: { width: selfieOutputWidth(rect) } },
    ],
    { compress: SELFIE_IMAGE_QUALITY, format: ImageManipulator.SaveFormat.JPEG },
  );
  return result.uri;
}

export async function compressSelfieImage(uri: string): Promise<string> {
  let actions: ImageManipulator.Action[] = [];
  try {
    const { width, height } = await imageSize(uri);
    const longest = Math.max(width, height);
    if (longest > 1280) {
      actions = [
        width >= height ? { resize: { width: 1280 } } : { resize: { height: 1280 } },
      ];
    }
  } catch {
    /* size unknown — recompress without resizing */
  }
  const result = await ImageManipulator.manipulateAsync(uri, actions, {
    compress: SELFIE_IMAGE_QUALITY,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  return result.uri;
}
