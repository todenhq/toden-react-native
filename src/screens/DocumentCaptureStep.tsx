import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { cameraBottomInset } from '../components/viewfinder/cameraInsets';

import { radius, spacing } from '../config/theme';
import {
  ID_TYPES,
  documentGuideAspect,
  documentName as nameOfDocument,
  getScanSides,
  shortDocumentLabel,
  specimenTitle,
} from '../config/idTypes';
import { regionCountryName } from '../config/regions';
import { withRetry } from '../services/retry';
import { mapToVerificationError, safeReportError } from '../services/errors';
import { declinedRefusalOf } from '../lib/session-declined';
import { compressDocumentImage, compressVideo, cropCardRegion, cropGuideRegion, cropToDocumentCorners, rotateImage } from '../services/mediaCompress';
import { undoDegrees } from '../capture/documentTurn';
import type { CornerFraming } from '../capture/useCornerGate';
import { MAX_VIDEO_BYTES } from '../config/captureSettings';
import type { DocumentCapturePhase } from '../store/verificationStore';
import {
  afterDocumentCapture,
  documentCaptureMethods,
  recordsDocumentAudio,
  type DocumentSideSource,
} from '../config/documentCaptureMethods';
import { useEffectiveCountry, useFlowState, useVerificationConfig, useVerificationStore, useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { UiButton } from '../components/UiButton';
import { useUploadErrorSheet } from '../components/UploadErrorSheet';
import { UiPulseLoader } from '../components/UiPulseLoader';
import { CameraPhase, type CaptureTurn } from './document/CameraPhase';
import { CameraPermissionView, CameraUnavailableView, CameraPermissionPrimingView } from '../components/CameraPermissionView';
import { ReadyPrimer } from '../components/ReadyPrimer';
import { documentReady } from '../components/readyPrimerContent';
import { DocumentScanPreview } from './document/DocumentScanPreview';
import { DocumentCropper } from '../components/DocumentCropper';
import { DocumentReview } from '../components/DocumentReview';
import { scanMrzFromImage } from '../mrz/textRecognizer';
import { Icon } from '../components/Icon';
import { useDocumentCamera, type DocumentCamera } from './document/useDocumentCamera';
import { useDocumentMicrophone, type DocumentMicrophone } from './document/useDocumentMicrophone';
import { DocumentHandover } from './document/DocumentHandover';
import { useCheckPassedHold } from '../components/useCheckPassedHold';
import { UploadPhase } from './document/UploadPhase';
import { SampleDocumentAction } from '../components/SampleDocumentAction';
import { StepFooter } from '../components/StepFooter';
import { isPassportIdType, type PickedSample } from '../lib/sampleDocuments';
import { CaptureCheckNotice } from './document/CaptureCheckNotice';
import { DocImage } from './document/DocImage';
import { ConsentedSilentFrontCapture } from './document/ConsentedSilentFrontCapture';
import { silentCaptureEnabled } from '../lib/silentCapture';
import { useText } from '../i18n/useText';
import { useFlowLanguage } from '../i18n/useFlowLanguage';
import { isBusinessFlow } from '../config/business';
import {
  captureCheckProblems,
  captureCheckRequests,
  captureRejectionDetail,
  chipAccessRead,
  holderNationality,
  documentCountrySwitch,
  problemsAfterCountrySwitch,
  runCaptureChecks,
  type CaptureProblem,
} from '../lib/documentCaptureCheck';
import type { DocumentCaptureSide } from '../services/api';
import { isPassportId } from '../lib/nfcIntro';
import {
  DOCUMENT_MEDIA_KEYS,
  dropCapture,
  emptySideRecordings,
  recordCapture,
  uploadDocumentSides,
  type DocumentRecordingSide,
} from '../lib/documentRecordings';
import {
  documentPreviewToRestore,
  keptDocumentPreview,
  restoredRecordings,
  type DocumentCapturePreview,
} from '../lib/documentCapturePreview';
import { useResumedDocumentReview } from './document/useResumedDocumentReview';
import { PreviewSkeleton } from '../components/PreviewSkeleton';
import { recordCountryChoice, recordJourneyEvent, recordUploadFailure } from '../lib/step-log';
import { countryPickerStep, countrySelectOptions, idTypeOfferedIn } from '../store/derive';
import { useMultiIdPlan } from '../lib/use-multi-id-plan';
import { readFileMetadata, rememberFileMetadata, type FileMetadataValues } from '../lib/file-metadata';

// Document capture — the RN mirror of the Flutter/web DocumentCaptureStep.
// Phases: front → front-preview → back → review (two-sided); front → review
// (one-sided). Manual shutter (VisionCamera) or gallery upload; each side is
// compressed (OCR-conservative) then eagerly uploaded on Continue with retry.
//
// Which of the two ways in is offered comes from `documentCaptureMethods`
// (allowDocumentScan / allowDocumentUpload). With scanning off, each side is
// UploadPhase instead of the camera, and the camera's hooks are never mounted.
//
// On a multi-ID flow the review is handed to the store as the step is left, so
// Back into that ID reopens on its photos rather than on the camera
// (lib/documentCapturePreview). Continue there moves on without uploading
// again: the sides are already uploaded and their ids restored. A retake ends
// it and works as ever. A resumed session's ID reopens on its review the same
// way, its photos fetched from the server by their media ids
// (useResumedDocumentReview), the card's skeleton pulsing meanwhile; a side
// that cannot load leaves the camera, as before.
//
// Before moving on, each uploaded side goes past the server's capture check
// (lib/documentCaptureCheck): no face on the printed photo, or a barcode that
// will not read, turns the review footer into a retake notice with "Continue
// anyway" under it. A document cut off by its photo offers the retake alone:
// the verification would fail it. A document from another country offers no
// way past either, but when the flow offers the country it names (with the
// same ID type) "Switch to {country}" moves there in one tap, keeping the
// photos and the uploads: the server reuses the reading it already made.
// "Choose another country" remembers that country, so picking it keeps the
// photos too (store/document-country.ts). A failed or slow check reads as no
// problem.
//
// The per-phase title/description live in the SHEET HEADER (VerificationFlow reads the
// synced `documentCapturePhase` from the store and calls `documentCaptureMeta` in components/stepHeaderCopy),
// not in the body — mirroring Flutter's header `docReviewPhase` sync.

/** Bound on how long Continue waits for the supplementary document video. */
const DOC_VIDEO_WAIT_MS = 8000;
// How long the photo library takes to slide away on iOS before another screen
// can open.
const PICKER_CLOSE_MS = 450;

export function DocumentCaptureStep(): React.ReactElement {
  const config = useVerificationConfig();
  const methods = documentCaptureMethods(config);
  const resumed = useResumedDocumentReview();
  const selectedIdType = useFlowState((s) => s.selectedIdType);
  const setDocumentCapturePhase = useFlowState((s) => s.setDocumentCapturePhase);
  const loading = resumed.status === 'loading';
  useEffect(() => {
    if (loading) setDocumentCapturePhase('review');
  }, [loading, setDocumentCapturePhase]);
  if (loading) {
    // The review's card, on its way: the document's own shape.
    return (
      <PreviewSkeleton
        style={{ width: '100%', aspectRatio: documentGuideAspect(selectedIdType), borderRadius: radius.sm, marginTop: 36 }}
      />
    );
  }
  const preview = resumed.status === 'ready' ? resumed.preview : null;
  // The camera's hooks live in their own wrapper so an upload-only workflow
  // (`allowDocumentScan: false`) never mounts them: no permission read, no
  // device enumeration, no prompt. The element types stay fixed for a given
  // config, so the capture state below keeps the step's whole lifetime.
  return methods.scan ? (
    <ScanningDocumentCapture allowUpload={methods.upload} resumed={preview} />
  ) : (
    <DocumentCapture camera={null} microphone={null} allowUpload resumed={preview} />
  );
}

function ScanningDocumentCapture({
  allowUpload,
  resumed,
}: {
  allowUpload: boolean;
  resumed: DocumentCapturePreview | null;
}): React.ReactElement {
  const config = useVerificationConfig();
  const camera = useDocumentCamera(config.onError);
  const microphone = useDocumentMicrophone();
  return <DocumentCapture camera={camera} microphone={microphone} allowUpload={allowUpload} resumed={resumed} />;
}

function DocumentCapture({
  camera,
  microphone,
  allowUpload,
  resumed,
}: {
  /** Null in upload-only mode, where each side is a photo from the device. */
  camera: DocumentCamera | null;
  microphone: DocumentMicrophone | null;
  allowUpload: boolean;
  /** A resumed session's review, its photos fetched from the server; read once, at mount. */
  resumed: DocumentCapturePreview | null;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const language = useFlowLanguage().code;
  // A side that did not upload opens the error sheet; Try again sends the
  // same sides again (components/UploadErrorSheet).
  const { show: showUploadError, sheet: uploadErrorSheet } = useUploadErrorSheet();
  const continueRef = useRef<() => void>(() => {});
  const config = useVerificationConfig();
  const selectedIdType = useFlowState((s) => s.selectedIdType);
  const api = useFlowState((s) => s.api);
  const setMediaId = useFlowState((s) => s.setMediaId);
  const clearMediaIds = useFlowState((s) => s.clearMediaIds);
  const setMrzScan = useFlowState((s) => s.setMrzScan);
  const mrzScan = useFlowState((s) => s.mrzScan);
  // Moved on by a retake of that side, so a photo-page read still running for
  // the photo it replaced cannot land after the retake cleared the code. Per
  // side: retaking the back must not throw away the front's read.
  const mrzReadGenerationRef = useRef<Record<DocumentCaptureSide, number>>({ front: 0, back: 0 });
  const country = useEffectiveCountry();
  const setDocumentCapturePhase = useFlowState((s) => s.setDocumentCapturePhase);
  const setImmersiveCapture = useFlowState((s) => s.setImmersiveCapture);
  const store = useVerificationStore();
  const nextStep = useFlowState((s) => s.nextStep);
  const keepDocumentPreview = useFlowState((s) => s.keepDocumentPreview);
  // The review this ID already finished, when Back on a multi-ID flow reopened
  // it: the step opens on it, exactly as it was left. Read once, at mount.
  const [restoredReview] = useState(() => documentPreviewToRestore(store.getState()) ?? resumed);
  const sessionId = useFlowState((s) => s.sessionId);
  // Where "Choose another country" goes when the capture check finds the
  // document is from another country; null when the flow has no picker (a
  // locked country).
  const countryStep = useFlowState(countryPickerStep);
  const serverConfig = useFlowState((s) => s.serverConfig);
  const multiIdPlan = useMultiIdPlan();
  // A review reopened by the country hint was checked against another
  // country: Continue checks it again, on the uploads already made. Taken
  // from the store at once, so a later visit opens on the camera as ever.
  const recheckRestored = restoredReview?.recheck === true;
  useEffect(() => {
    if (recheckRestored) store.getState().clearDocumentPreview();
  }, [recheckRestored, store]);

  // In the flow's language (config/idTypes.ts documentName).
  const documentLabel = nameOfDocument(
    (selectedIdType && Object.values(ID_TYPES).flat().find((d) => d.key === selectedIdType)?.label) || 'Document',
    t,
  );
  // What the step calls it: "Passport", not "International Passport".
  const documentName = shortDocumentLabel(selectedIdType ?? null, documentLabel, t);
  const scanSides = selectedIdType ? getScanSides(selectedIdType) : 'front_only';
  const isTwoSided = scanSides === 'front_and_back';

  const guideAspect = documentGuideAspect(selectedIdType);

  const [phase, setPhase] = useState<DocumentCapturePhase>(restoredReview ? 'review' : 'front');
  const [turnOver, setTurnOver] = useState(false); // the back follows the front untapped
  const [frontUri, setFrontUri] = useState<string | null>(restoredReview?.front ?? null);
  const [backUri, setBackUri] = useState<string | null>(restoredReview?.back ?? null);
  // Showing a restored review whose sides are already uploaded: Continue moves
  // on without sending them again. Any retake ends it.
  const [restored, setRestored] = useState(restoredReview != null);
  const [busy, setBusy] = useState(false); // compressing a fresh capture
  const [uploading, setUploading] = useState(false);
  const [retryInfo, setRetryInfo] = useState<{ attempt: number; total: number } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [cropUri, setCropUri] = useState<string | null>(null); // gallery photo awaiting crop
  /** The gallery photo's own details, being read while it is cropped (lib/file-metadata). */
  const pickedDetailsRef = useRef<Promise<FileMetadataValues | null> | null>(null);
  const [picking, setPicking] = useState(false); // the photo library is open
  // What the server's capture check found wrong with the uploaded sides. Set
  // only when there is something to retake; any new capture clears it, so the
  // next Continue uploads and checks again.
  const [captureProblems, setCaptureProblems] = useState<CaptureProblem[] | null>(null);
  // Best-effort document videos recorded alongside each side's still (uploaded as
  // document_front_video / document_back_video), with the number of the capture
  // each belongs to (lib/documentRecordings.ts). A ref: it doesn't drive the UI.
  // A restored review starts with its own clips, so a retake of one side still
  // sends the other side's beside its photo.
  const recordingsRef = useRef(restoredReview ? restoredRecordings(restoredReview) : emptySideRecordings());
  // How each side's photo arrived, for the review switch (afterDocumentCapture).
  const sourcesRef = useRef<{ front: DocumentSideSource; back: DocumentSideSource }>({ front: null, back: null });
  // The review is off and a scan is moving straight on. A problem brings the
  // review back: that is where its Retake and Try Again live.
  const [handingOver, setHandingOver] = useState(false);
  const handoverStartedRef = useRef(false);
  const checkPassed = useCheckPassedHold();
  const showHandover = handingOver && phase === 'review' && !uploadError && !captureProblems;

  // Publish the sub-phase so the sheet header (VerificationFlow) shows the right title.
  useEffect(() => {
    setDocumentCapturePhase(showHandover ? 'checking' : phase);
  }, [phase, showHandover, setDocumentCapturePhase]);

  // ── Camera permission + availability ───────────────────────────────────────
  // Owned by `useDocumentCamera` (called by ScanningDocumentCapture), so
  // `camera` is null in upload-only mode and every camera gate below is skipped.
  //
  // Gate the camera path on the user acknowledging the primer. Shown once for
  // the step, not per side — repeating it before the back of a card would be
  // noise, not a warning.
  // A restored review has already met the camera: a retake opens it directly.
  const [ready, setReady] = useState(restoredReview != null);
  // Sound on the clip: asked for once the person has met the camera step, and
  // settled before the viewfinder mounts, which fixes its audio when created.
  const wantsAudio = !!camera && recordsDocumentAudio(config);
  const waitingForMicrophone = wantsAudio && !microphone?.settled;
  const askMicrophone = microphone?.ask;
  useEffect(() => {
    if (wantsAudio && ready && camera?.perm === 'granted') askMicrophone?.();
  }, [wantsAudio, ready, camera?.perm, askMicrophone]);
  // Tell the shell when the full-bleed camera is on screen. Scoped tightly:
  // only the live preview earns the whole display — the ready primer, the
  // permission screens, the previews and the review all keep their chrome.
  //
  // No unmount cleanup: VerificationFlow already scopes the flag to this step, and a
  // cleanup here would fire during any remount and fight the effect that had
  // just raised it.
  const cameraLive =
    (phase === 'front' || phase === 'back') &&
    ready &&
    !waitingForMicrophone &&
    !!camera &&
    camera.perm === 'granted' &&
    camera.hasDevice;
  useEffect(() => {
    setImmersiveCapture(cameraLive);
  }, [cameraLive, setImmersiveCapture]);

  // ── Capture → compress → store for the current side ────────────────────────
  const storeCapture = useCallback(
    async (
      rawUri: string,
      source: 'camera' | 'upload',
      videoPath: string | null = null,
      fromCrop = false,
      // The original's own details, read before it was cropped (lib/file-metadata).
      original: Promise<FileMetadataValues | null> | null = null,
    ) => {
      setBusy(true);
      setUploadError(null);
      setCaptureProblems(null);
      try {
        // A camera photo was written once, by its crop: it is not encoded again
        // (lib/documentStill.ts).
        const compressed = await compressDocumentImage(rawUri, { fromCrop });
        // Kept with the file sent: cropping and compressing strip them.
        rememberFileMetadata(compressed, original);
        // Read the MRZ off the FRONT while we have it. It is the key that
        // unlocks the chip, and taking it from the photo the user just captured
        // is what spares them scanning the same passport a second time.
        // Best-effort in every sense: most documents have no MRZ, and one that
        // does not read simply leaves the chip step to ask.
        if (phase !== 'back') {
          const generation = mrzReadGenerationRef.current.front;
          void scanMrzFromImage(compressed)
            .then((scan) => {
              if (scan && generation === mrzReadGenerationRef.current.front) setMrzScan(scan, 'front');
            })
            // Explicit, even though the scanner already swallows its own
            // errors: this sits inside the capture path, and the claim above
            // that it is best-effort has to hold for anything that can reject
            // — including a future change to the store setter.
            .catch(() => undefined);
        }
        const side = phase === 'back' ? 'back' : 'front';
        sourcesRef.current[side] = source;
        // A new capture of this side: its own recording, never an earlier
        // capture's (a gallery photo has none).
        recordCapture(recordingsRef.current, side, source === 'camera' ? videoPath : null, source);
        if (side === 'back') setBackUri(compressed);
        else setFrontUri(compressed);
        const next = afterDocumentCapture(config, {
          side,
          twoSided: isTwoSided,
          ...sourcesRef.current,
          hasBack: side === 'back' || !!backUri,
        });
        if (next === 'preview-front') setPhase('front-preview');
        else if (next === 'scan-back') {
          // Nothing was tapped, so they are still holding up the front.
          setTurnOver(true);
          setPhase('back');
        }
        else {
          setPhase('review');
          setHandingOver(next === 'hand-over');
        }
      } finally {
        setBusy(false);
      }
    },
    [phase, isTwoSided, setMrzScan, config, backUri],
  );

  // A Sandbox sample stands in for this side, or, picked for an ID card's
  // front, for both sides at once: its local file is the photo, not encoded
  // again, so the upload still knows it as the sample (lib/sampleDocuments.ts).
  const takeSamples = useCallback(
    (picked: PickedSample[]) => {
      const [first, back] = picked;
      if (!first) return;
      setUploadError(null);
      setCaptureProblems(null);
      const side = phase === 'back' ? 'back' : 'front';
      const sides = side === 'front' && back && isTwoSided ? [['front', first.uri], ['back', back.uri]] as const : [[side, first.uri]] as const;
      for (const [s, uri] of sides) {
        sourcesRef.current[s] = 'upload';
        recordCapture(recordingsRef.current, s, null, 'upload');
        if (s === 'back') setBackUri(uri);
        else setFrontUri(uri);
      }
      setPhase(side === 'front' && isTwoSided && sides.length === 1 ? 'front-preview' : 'review');
    },
    [phase, isTwoSided],
  );

  // Gallery upload: pick the raw photo (no native editor), then open the SDK's
  // interactive ID-card cropper — mirrors the Flutter SDK's _DocumentCropperScreen.
  // Live-camera capture: crop the full frame to the card-guide rectangle first
  // (mirrors Flutter's cropCardRegion), then store. Gallery photos skip this —
  // they're already cropped by the interactive cropper.
  const captureFromCamera = useCallback(
    async (rawUri: string, videoPath: string | null, viewAr: number, framing: CornerFraming | null, turn: CaptureTurn | null) => {
      setBusy(true);
      // The camera's own details (EXIF), read from its file before the crop.
      const original = readFileMetadata({ uri: rawUri, mimeType: 'image/jpeg' });
      try {
        // viewAr is the MEASURED preview box — full-screen capture shows a far
        // taller slice than the framed 3:4 box the old constant assumed, which
        // is why reviews came back wider than what the user framed.
        // The detected corners when the corner gate had them (the photo keeps
        // space past every corner); the guide crop only without a detector.
        const carded = await (framing
          ? cropToDocumentCorners(rawUri, framing.quad, framing.frameAspect)
          : turn
            ? cropGuideRegion(rawUri, viewAr, turn.guide)
            : cropCardRegion(rawUri, guideAspect, viewAr)
        ).catch(() => rawUri);
        // An upright slip is turned back to landscape, so the review, the upload
        // and the server see the document the usual way round.
        const upright = turn ? await rotateImage(carded, undoDegrees(turn.readTurn)).catch(() => carded) : carded;
        await storeCapture(upright, 'camera', videoPath, carded !== rawUri, original);
      } finally {
        setBusy(false);
      }
    },
    [guideAspect, storeCapture],
  );

  const pickFromGallery = useCallback(async () => {
    // Auto-capture is paused while the library and the crop screen are up, so
    // the camera underneath cannot take a photo of its own meanwhile.
    setPicking(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 1,
        // The library's EXIF, for the photo's own details (lib/file-metadata).
        exif: true,
      });
      if (!result.canceled && result.assets[0]) {
        // iOS also refuses to open a screen while the library is still sliding
        // away, so give it that moment first.
        if (Platform.OS === 'ios') await new Promise((resolve) => setTimeout(resolve, PICKER_CLOSE_MS));
        const asset = result.assets[0];
        // Its own details, read while the person crops it (lib/file-metadata).
        pickedDetailsRef.current = readFileMetadata({ uri: asset.uri, mimeType: asset.mimeType, size: asset.fileSize, name: asset.fileName, exif: asset.exif });
        setCropUri(asset.uri);
      }
    } finally {
      setPicking(false);
    }
  }, []);

  // Best-effort document video upload — never blocks or fails the flow.
  /**
   * How long the flow will WAIT for a document video before moving on is
   * DOC_VIDEO_WAIT_MS (lib/documentRecordings.ts does the waiting).
   *
   * The clip is supplementary evidence, but transcoding a 4K recording and
   * pushing it over a phone hotspot is slow — and it used to be awaited with no
   * bound, so the step sat on a spinner indefinitely after the photo had
   * already uploaded fine. The user could not reach the chip step at all.
   *
   * The upload is NOT cancelled at the deadline: it keeps running in the
   * background and still records its media id if it lands while its capture
   * is still the side's capture. Only the WAIT is bounded. The submission
   * waits for an upload still on its way, bounded too, so a slow clip still
   * reaches it (lib/documentRecordingUploads.ts).
   */
  const uploadRecording = useCallback(
    async (videoPath: string, side: DocumentRecordingSide): Promise<string | null> => {
      try {
        // The clip as it is when already small, else transcoded down (services/mediaCompress).
        const small = await compressVideo(videoPath);
        if (!small) return null; // nothing that fits Core's upload limit could be made of it
        const type = side === 'back' ? 'document_back_video' : 'document_front_video';
        return await withRetry(() => api.upload({ uri: small, type: 'video/mp4' }, type, { maxBytes: MAX_VIDEO_BYTES })).catch((err: unknown) => {
          recordUploadFailure(type);
          throw err;
        });
      } catch {
        /* supplementary — verification proceeds without the document video
           (dropped if it failed to upload) */
        return null;
      }
    },
    [api],
  );

  // ── Advance (VerificationFlow routes to liveness/submitted, or the next multi-ID ID) ─
  // Shared by a clean Continue and "Continue anyway". The media ids are already
  // in the store, so moving on never uploads or checks a second time.
  const advance = useCallback(() => {
    setCaptureProblems(null);
    // Kept on a multi-ID flow only (the store ignores it otherwise), so Back
    // into this ID reopens this review.
    if (selectedIdType && frontUri) {
      keepDocumentPreview(
        keptDocumentPreview(selectedIdType, frontUri, isTwoSided ? backUri : null, recordingsRef.current),
      );
    }
    nextStep();
  }, [nextStep, keepDocumentPreview, selectedIdType, frontUri, backUri, isTwoSided]);

  // ── Upload both sides, check they will read, then advance ──────────────────
  const handleContinue = useCallback(async () => {
    if (!frontUri) return;
    // A restored review's sides are already uploaded and their ids restored.
    if (restored && !recheckRestored) {
      advance();
      return;
    }
    setUploading(true);
    setUploadError(null);
    setCaptureProblems(null);
    setRetryInfo(null);
    const onRetry = (attempt: number, total: number) => setRetryInfo({ attempt, total });
    let uploaded: { side: DocumentCaptureSide; mediaId: string }[] = [];
    const recordings = recordingsRef.current;
    if (restored) {
      // The country hint's review: uploaded already, checked again only.
      const { documentFront, documentBack } = store.getState().mediaIds;
      uploaded = [
        ...(documentFront ? [{ side: 'front' as const, mediaId: documentFront }] : []),
        ...(isTwoSided && documentBack ? [{ side: 'back' as const, mediaId: documentBack }] : []),
      ];
    } else {
      try {
        uploaded = await uploadDocumentSides(
          [
            {
              side: 'front',
              uri: frontUri,
              recording: recordings.front.path,
              capture: recordings.front.capture,
              source: recordings.front.source,
            },
            ...(isTwoSided && backUri
              ? [
                  {
                    side: 'back' as const,
                    uri: backUri,
                    recording: recordings.back.path,
                    capture: recordings.back.capture,
                    source: recordings.back.source,
                  },
                ]
              : []),
          ],
          {
            uploadStill: (uri, side, source) =>
              withRetry(
                () =>
                  api.upload(
                    { uri, type: 'image/jpeg' },
                    side === 'back' ? 'document_back' : 'document_front',
                    source ? { capture: source } : {},
                  ),
                { onRetry },
              ),
            uploadRecording,
            setMediaId,
            clearMediaIds,
            attachRecording: store.getState().attachDocumentRecording,
            trackRecording: store.getState().trackDocumentRecording,
            isCurrent: (side, capture) => recordingsRef.current[side].capture === capture,
            recordingWaitMs: DOC_VIDEO_WAIT_MS,
          },
        );
      } catch (err) {
        setRetryInfo(null);
        setUploading(false);
        // A declined session ends the flow on its own screen (the API client
        // marked it), which reports onError once: no sheet, no second report.
        if (declinedRefusalOf(err)) return;
        recordUploadFailure('document_front');
        const verificationError = mapToVerificationError(err, 'upload', t);
        setUploadError(verificationError.message);
        showUploadError(err, { retry: () => continueRef.current() });
        safeReportError(config.onError, verificationError);
        return;
      }
    }
    setRetryInfo(null);

    // The same workflow the submission will carry: a KYB flow's document is
    // the applicant's own leg, which submits under the mapped applicant
    // workflow (store/submitApplicant). Best-effort throughout:
    // runCaptureChecks never throws and gives up on a side after 15s.
    const workflowId = isBusinessFlow(config) ? config.applicantWorkflowId : config.workflowId;
    const requests = selectedIdType
      ? captureCheckRequests(uploaded, {
          country,
          idType: selectedIdType,
          ...(workflowId ? { workflowId } : {}),
          ...(sessionId ? { sessionId } : {}),
        })
      : [];
    const results = await runCaptureChecks(requests, (body, signal) => api.checkDocumentCapture(body, signal));
    // The chip's key the check read off the zone stands in for an on-device
    // read that missed (it often does on a hand-held photo), so the chip step
    // goes straight to the read. The store keeps a code already held and takes
    // it only when the chip step runs; a retake of the side it came from drops
    // either.
    const checked = chipAccessRead(results, { passport: isPassportId(selectedIdType) });
    if (checked) store.getState().adoptCheckedMrzScan(checked.scan, checked.side);
    // Whose accent the liveness voice speaks: the holder's, where the document
    // names a nationality other than its own country (a residence card).
    store.getState().setHolderNationality(holderNationality(results));
    const problems = captureCheckProblems(results);
    setUploading(false);
    if (problems.length > 0) {
      // Each problem a rejection (drop-off insights): the second and later save at once.
      for (const problem of problems) recordJourneyEvent('capture_rejected', captureRejectionDetail(problem.kind));
      setCaptureProblems(problems);
      return;
    }
    // "Checking your {document}" turns into a tick before the step moves on
    // (lib/check-passed-hold.ts); the review's Continue goes at once.
    if (handingOver) checkPassed.pass(advance);
    else advance();
  }, [
    frontUri,
    backUri,
    isTwoSided,
    api,
    setMediaId,
    clearMediaIds,
    config,
    showUploadError,
    uploadRecording,
    selectedIdType,
    country,
    sessionId,
    advance,
    handingOver,
    checkPassed.pass,
    restored,
    recheckRestored,
    store,
  ]);
  continueRef.current = () => void handleContinue();

  // The scan that just landed uploads with no Continue to press. Once per
  // capture: the review's own buttons take over if this one needs them.
  useEffect(() => {
    if (!handingOver || phase !== 'review' || handoverStartedRef.current) return;
    handoverStartedRef.current = true;
    void handleContinue();
  }, [handingOver, phase, handleContinue]);

  const retake = (side: DocumentCaptureSide) => {
    // The photo page's code goes with the photo: a retake may be of another
    // document, whose chip the old key would not unlock. Only this side is
    // photographed again (the other is kept), so a code read off the kept
    // side stays. (An ID card's zone is on its back, so the back's retake
    // drops a code read there.)
    mrzReadGenerationRef.current[side] += 1;
    store.getState().clearMrzScan(side);
    setRestored(false);
    setHandingOver(false);
    handoverStartedRef.current = false;
    sourcesRef.current[side] = null;
    setUploadError(null);
    setCaptureProblems(null);
    setTurnOver(false);
    // Any recording upload still in flight for the old capture is now stale:
    // never stored, and the submission no longer waits for it.
    dropCapture(recordingsRef.current, side);
    store.getState().forgetStaleDocumentRecordings();
    if (side === 'back') {
      setBackUri(null);
      setPhase('back');
    } else {
      setFrontUri(null);
      setPhase('front');
    }
  };

  // Another document altogether (the wrong-country sheet's "Scan a document
  // from {picked}"): every side is taken again, not only the front, so no
  // side of the other country's document is left behind in the review.
  const retakeDocument = () => {
    if (isTwoSided) {
      sourcesRef.current.back = null;
      dropCapture(recordingsRef.current, 'back');
      store.getState().forgetStaleDocumentRecordings();
      setBackUri(null);
      // Both photos go, so the code goes whichever side it was read from.
      mrzReadGenerationRef.current.back += 1;
      store.getState().clearMrzScan();
    }
    retake('front');
  };

  // "Switch to {country}" (lib/documentCaptureCheck documentCountrySwitch):
  // offered only when the flow has a country picker that offers the
  // document's country, with the same ID type, and the run is not multi-ID.
  const switchCountry = captureProblems
    ? documentCountrySwitch(captureProblems, selectedIdType ?? null, {
        countries: countrySelectOptions({ config: store.getState().config, serverConfig }),
        offersIdType: (code, idType) => idTypeOfferedIn({ config: store.getState().config, serverConfig }, code, idType),
        multiId: multiIdPlan !== null,
        canPickCountry: countryStep !== null,
      })
    : null;

  // The switch keeps the ID type, the photos and the uploads, so nothing is
  // scanned or sent again: the server reuses the reading it already made.
  // Anything else the check found (a cut-off photo) still has to be fixed,
  // so only a clean result moves on, exactly as a clean Continue does.
  const switchToDocumentCountry = () => {
    if (!switchCountry || !selectedIdType || !captureProblems) return;
    const from = store.getState().selectedCountry ?? country;
    store.getState().switchDocumentCountry(switchCountry, selectedIdType);
    if (store.getState().selectedCountry !== switchCountry) return;
    // The applicant's choice, so it is on the journey; the ID stays as it is.
    recordCountryChoice(from, switchCountry);
    const remaining = problemsAfterCountrySwitch(captureProblems);
    if (remaining.length > 0) {
      setCaptureProblems(remaining);
      return;
    }
    advance();
  };

  // Back to the country picker. These photos are of a document the picked
  // country cannot use, so none of them goes with the next pick, unless that
  // pick is the document's own country (the hint, store/document-country.ts),
  // which brings the review and its uploads back to be checked again.
  const chooseAnotherCountry = countryStep
    ? () => {
        if (switchCountry && selectedIdType && frontUri) {
          store
            .getState()
            .holdDocumentCountryHint(
              switchCountry,
              keptDocumentPreview(selectedIdType, frontUri, isTwoSided ? backUri : null, recordingsRef.current),
            );
        }
        clearMediaIds(DOCUMENT_MEDIA_KEYS);
        store.getState().goToStep(countryStep);
      }
    : null;

  // Interactive ID-card cropper for a gallery photo (Modal — overlays whatever
  // capture sub-screen triggered the upload, including the sim's "camera unavailable").
  // With the camera open it is handed to CameraPhase, which opens it inside the
  // camera's own full-screen modal: opened from the sheet below, iOS refused it.
  const cropper = cropUri ? (
    <DocumentCropper
      uri={cropUri}
      // The document's own shape: the cropper stands a NIN slip's box upright
      // on a phone, and hands back the crop already turned to landscape.
      aspect={guideAspect}
      documentLabel={selectedIdType ? documentLabel : undefined}
      onCancel={() => setCropUri(null)}
      onConfirm={(out) => {
        setCropUri(null);
        void storeCapture(out, 'upload', null, false, pickedDetailsRef.current);
        pickedDetailsRef.current = null;
      }}
    />
  ) : null;

  // ── Capture (front/back) ───────────────────────────────────────────────────
  // Two distinct error states, distinguished by hardware vs permission (both
  // states keep the title/description in the header, and always offer the gallery
  // escape hatch). These never overlap: one needs a device, the other needs none.
  if (phase === 'front' || phase === 'back') {
    // Sandbox only: a sample in place of a capture (renders nothing elsewhere).
    // Pinned above "Protected by" (StepFooter), never at the end of the
    // scrolling body, so a tester sees it without scrolling (user, 2026-12-12).
    // Only the sample: the screen's own buttons stay in its content.
    const sampleOffer = (
      <SampleDocumentAction
        input={{ type: phase === 'back' ? 'document_back' : 'document_front', passport: isPassportIdType(selectedIdType) }}
        withBack={phase === 'front' && isTwoSided}
        onPick={takeSamples}
        disabled={busy}
      />
    );
    const pinnedSampleOffer = <StepFooter>{sampleOffer}</StepFooter>;
    if (!camera) {
      // Upload-only: no ready primer (it describes a camera scan), no
      // permission screens, no viewfinder. The pick runs the same cropper and
      // store path a gallery photo takes from the camera screen.
      return (
        <>
          {cropper}
          <UploadPhase
            isBack={phase === 'back'}
            documentLabel={documentName}
            isTwoSided={isTwoSided}
            busy={busy}
            onUpload={pickFromGallery}
          />
          {pinnedSampleOffer}
        </>
      );
    }
    if (camera.cameraUnavailable) {
      // No back-camera hardware (e.g. a simulator) — permission is moot here.
      return (
        <>
          {cropper}
          <CameraUnavailableView onUpload={pickFromGallery} />
          {pinnedSampleOffer}
        </>
      );
    }
    if (!ready) {
      // "Here's what happens next", BEFORE the OS prompt — and shown even when
      // permission is already granted, since it is about what the step asks of
      // the user rather than about access.
      return (
        <>
          {cropper}
          <ReadyPrimer
            content={documentReady(documentName)}
            // The camera guide's own sample of the document being read,
            // turning over only when it has two sides.
            hero={
              <DocumentScanPreview
                subject={{
                  idType: selectedIdType ?? null,
                  title: specimenTitle(selectedIdType ?? null, documentLabel, t),
                  country: country ? regionCountryName(country, language) : null,
                  countryCode: country ?? null,
                }}
                twoSided={isTwoSided}
                accent={colors.primary}
              />
            }
            onReady={() => setReady(true)}
          />
          {pinnedSampleOffer}
        </>
      );
    }
    if (camera.showPrimer) {
      // Primer before the OS prompt — camera not started yet.
      return (
        <>
          {cropper}
          <CameraPermissionPrimingView
            message={t('primer.camera.bodyDocument')}
            onGrant={camera.requestAccess}
          />
        </>
      );
    }
    if (camera.permissionDenied) {
      // A real camera exists but the OS blocked access.
      return (
        <>
          {cropper}
          <CameraPermissionView onRetry={camera.requestAccess} onUpload={pickFromGallery} />
          {pinnedSampleOffer}
        </>
      );
    }
    if (waitingForMicrophone) {
      // The OS prompt is up, or about to be.
      return (
        <>
          {cropper}
          <View style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
            <UiPulseLoader size={48} />
          </View>
        </>
      );
    }
    const isBack = phase === 'back';

    return (
      <>
        <CameraPhase
          overlay={cropper}
          isBack={isBack}
          twoSided={isTwoSided}
          cameraLive={cameraLive}
          active={camera.perm === 'granted'}
          documentLabel={documentName}
          guideAspect={guideAspect}
          busy={busy || picking || !!cropUri}
          allowUpload={allowUpload}
          recordAudio={wantsAudio && !!microphone?.granted}
          country={country}
          idType={selectedIdType ?? undefined}
          mrzAlreadyCaptured={!!mrzScan}
          turnOver={turnOver}
          onMrz={(scan) => setMrzScan(scan, isBack ? 'back' : 'front')}
          onCapture={(uri, videoPath, viewAr, framing, turn) => void captureFromCamera(uri, videoPath, viewAr, framing, turn)}
          onUpload={pickFromGallery}
          onBack={() => store.getState().previousStep()}
          // The camera is a TRUE full-screen modal now, so it runs under the
          // home indicator and has to clear the real inset — the smaller value
          // that suited the inset sheet leaves the shutter under the gesture bar.
          bottomInset={cameraBottomInset()}
        />
      </>
    );
  }

  // ── Front preview (two-sided) ──────────────────────────────────────────────
  if (phase === 'front-preview') {
    return (
      <View>
        <DocImage uri={frontUri!} aspect={guideAspect} label={t('uploadDocument.review.front')} />
        <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.md }}>
          <View style={{ flex: 1 }}>
            <UiButton
              label={camera ? t('common.retake') : t('uploadDocument.replace')}
              variant="outline"
              leadingIcon="refresh"
              onPress={() => retake('front')}
            />
          </View>
          <View style={{ flex: 1 }}>
            <UiButton
              label={camera ? t('uploadDocument.frontPreview.nextScanBack') : t('uploadDocument.frontPreview.nextAddBack')}
              onPress={() => setPhase('back')}
            />
          </View>
        </View>
      </View>
    );
  }

  // ── Review ─────────────────────────────────────────────────────────────────
  // Silent capture (lib/silentCapture): the rear camera is closed and the
  // person is looking at their photo, so one unposed front-camera frame is
  // taken, headless, once biometric consent allows it (lib/silentCaptureConsent).
  // Keyed on the captures, so a retake's review takes its own.
  const silentFront =
    camera && camera.perm === 'granted' && silentCaptureEnabled(config) ? (
      <ConsentedSilentFrontCapture key={`${frontUri ?? ''}|${backUri ?? ''}`} />
    ) : null;
  if (showHandover) {
    return (
      <>
        {silentFront}
        {uploadErrorSheet}
        <DocumentHandover
          retryInfo={uploading ? retryInfo : null}
          documentName={documentName}
          passed={checkPassed.passed}
        />
      </>
    );
  }
  return (
    <>
      {silentFront}
      {uploadErrorSheet}
      <DocumentReview
      mode={camera ? 'scan' : 'upload'}
      frontUri={frontUri!}
      backUri={isTwoSided ? backUri : null}
      aspect={guideAspect}
      isBusy={uploading}
      busyOverlay={
        // Standard upload loader — a dark scrim + the pulse-ring loader, drawn
        // INSIDE the preview frame, mirroring the web/Flutter SDKs (and the
        // liveness selfie review).
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(0,0,0,0.45)',
          }}
        >
          <UiPulseLoader size={48} />
        </View>
      }
      onRetakeFront={() => retake('front')}
      onRetakeBack={() => retake('back')}
      // The sides the check had a problem with: dotted on the review's tab,
      // and the card turns to the first of them.
      problemSides={captureProblems ? [...new Set(captureProblems.map((p) => p.side))] : undefined}
      footer={
        <>
          {retryInfo && uploading ? (
            <UiText variant="bodySmall" color={colors.warning} style={{ textAlign: 'center', marginBottom: spacing.sm }}>
              {t('uploadDocument.review.retrying', { attempt: retryInfo.attempt, total: retryInfo.total })}
            </UiText>
          ) : null}
          {uploadError ? (
            // The error sheet says why; a retry stays here once it is closed.
            <UiButton label={t('uploadDocument.tryAgain')} onPress={handleContinue} loading={uploading} />
          ) : captureProblems ? (
            // A side will not read: retake it, or carry on with what was sent.
            <CaptureCheckNotice
              problems={captureProblems}
              uploadOnly={!camera}
              idType={selectedIdType ?? null}
              pickedCountry={country ?? ''}
              switchCountry={switchCountry}
              onSwitchCountry={switchToDocumentCountry}
              onRetake={retake}
              onRetakeDocument={retakeDocument}
              onChangeCountry={chooseAnotherCountry}
              onContinueAnyway={advance}
            />
          ) : (
            <UiButton label={t('common.continue')} onPress={handleContinue} loading={uploading} />
          )}
        </>
      }
      />
    </>
  );
}
