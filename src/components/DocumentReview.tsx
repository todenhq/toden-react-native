import React, { useEffect, useState } from 'react';
import { useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';

import { useTheme } from './runtime';
import { Icon } from './Icon';
import { UiText } from './Typography';
import { DocumentReviewCard, type ReviewSide } from './DocumentReviewSide';
import { DocumentViewer } from './DocumentViewer';
import { reviewCardWidth } from '../lib/documentTile';
import { reviewSideFor, type CardFace } from '../lib/cardFlip';
import { documentReviewCopy, type DocumentCaptureMode } from './documentReviewCopy';
import { radius, spacing } from '../config/theme';
import { useText } from '../i18n/useText';

// ─── Document review ──────────────────────────────────────────────────────────
//
// What the user sees once their document is captured.
//
// The two-sided version once stacked the sides full-width with a retake button
// under each, which on a phone pushed the back image AND the Continue button
// below the fold: people reported not realising there was anything left to do.
// Side by side fixed that but made each card too small to check the print,
// and stacking them again (2026-12-09, morning) put two pictures to compare
// where the eye only needs one at a time. So (user, 2026-12-09):
//
//   • ONE card (DocumentReviewCard), the full width of the column, as the
//     verification result page draws a document: the photo the card itself,
//     the selfie's fine ring round it;
//   • a two-sided document has a Front / Back tab above it; the tab's pill
//     slides and the card turns over to the side chosen, the way the sample
//     turns over in the camera between the sides (lib/cardFlip.ts); a flick
//     across the card turns it too, the way the finger went;
//   • a side the capture check had a problem with shows a warning dot on its
//     tab, and the card opens on (or turns to) that side;
//   • Retake under the card retakes the side shown, and says which;
//   • the action bar at the BOTTOM of the viewport, so Continue is visible
//     however tall the content gets;
//   • tap the card to open the viewer on the side shown: zoom, rotate, and
//     the same Front / Back tab turning the same way.
//
// Mirrors the web SDK's DocumentReview and Flutter's document_review.dart so
// all three behave the same.
//
// Unlike Flutter, the step here sits inside the sheet's own ScrollView (which
// already carries the bottom safe-area inset), so the footer is pushed down by
// a flexible spacer rather than pinned with a hand-computed inset.
//
// The words follow `mode` (see documentReviewCopy): an upload-only workflow
// never showed a camera, so it says "Replace" and "added".

export function DocumentReview({
  frontUri,
  backUri,
  aspect,
  isBusy,
  busyOverlay,
  footer,
  onRetakeFront,
  onRetakeBack,
  problemSides = [],
  mode = 'scan',
}: {
  frontUri: string;
  backUri?: string | null;
  /** The document's shape, width over height: each card is drawn in it. */
  aspect: number;
  /** Uploading: disables retake. */
  isBusy: boolean;
  /** Painted over each card while busy (the upload loader). */
  busyOverlay?: React.ReactNode;
  /** Errors, retry notices and the Continue button — below the images. */
  footer: React.ReactNode;
  onRetakeFront?: () => void;
  onRetakeBack?: () => void;
  /** Sides the capture check found a problem with, in its order: dotted on the tab, and shown first. */
  problemSides?: readonly CardFace[];
  /** How the photos got in: the camera (default) or chosen from the device. */
  mode?: DocumentCaptureMode;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const [zoomed, setZoomed] = useState<number | null>(null);
  const twoSided = !!backUri;
  const [shown, setShown] = useState<CardFace>(() => reviewSideFor(problemSides, twoSided));
  // Which way the card turns: a flick's, the way the finger went; a tab's,
  // the viewer's and a problem's, the scan guide's (absent).
  const [turn, setTurn] = useState<1 | -1 | undefined>(undefined);
  const showSide = (side: CardFace, way?: 1 | -1) => {
    setTurn(way);
    setShown(side);
  };
  // A problem found on the other side turns the card to it; a retake that
  // drops the back goes back to the front.
  const problemKey = problemSides.join(',');
  useEffect(() => {
    setTurn(undefined);
    setShown((current) => reviewSideFor(problemSides, twoSided, current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problemKey, twoSided]);
  const [columnWidth, setColumnWidth] = useState<number | null>(null);
  const { height: viewportHeight } = useWindowDimensions();

  const sides: ReviewSide[] = [
    {
      id: 'front',
      label: t('uploadDocument.review.front'),
      uri: frontUri,
      onRetake: onRetakeFront,
      problem: twoSided && problemSides.includes('front'),
    },
    ...(backUri
      ? [
          {
            id: 'back' as const,
            label: t('uploadDocument.review.back'),
            uri: backUri,
            onRetake: onRetakeBack,
            problem: problemSides.includes('back'),
          },
        ]
      : []),
  ];
  const copy = documentReviewCopy(mode, twoSided, t);
  const cardWidth =
    columnWidth != null ? reviewCardWidth({ columnWidth, viewportHeight, aspect, tabbed: twoSided }) : null;
  const shownIndex = twoSided && shown === 'back' ? 1 : 0;
  const onColumnLayout = (e: LayoutChangeEvent) => {
    const next = Math.round(e.nativeEvent.layout.width);
    setColumnWidth((prev) => (prev === next ? prev : next));
  };

  return (
    <View style={{ flex: 1 }}>
      {/* Says the capture is COMPLETE — the thing users were scrolling to find
          out. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            width: 20,
            height: 20,
            borderRadius: radius.full,
            backgroundColor: `${colors.success}26`,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="check" size={13} color={colors.success} />
        </View>
        <View style={{ width: spacing.xs }} />
        <UiText variant="bodySmall" style={{ fontWeight: '600' }}>
          {copy.status}
        </UiText>
      </View>

      <View style={{ height: spacing.md }} />

      {/* Top-aligned: the card is what the user checks first, so it sits
          where the eye lands rather than floating in the middle of the screen.
          Laid out once the column has been measured, so it is not drawn at
          one size and then another. */}
      <View onLayout={onColumnLayout} style={{ width: '100%' }}>
        {cardWidth != null ? (
          <DocumentReviewCard
            sides={sides}
            shown={shown}
            onShow={showSide}
            turn={turn}
            aspect={aspect}
            width={cardWidth}
            isBusy={isBusy}
            // Gated on isBusy HERE, not on the prop's existence. The tile
            // rendered it whenever it was provided (and the caller always
            // provides it), so the loader sat over the preview forever and
            // the screen read as permanently stuck.
            busyOverlay={isBusy ? busyOverlay : null}
            onZoom={() => setZoomed(shownIndex)}
            copy={copy}
          />
        ) : null}
      </View>

      <View style={{ height: spacing.xs }} />
      <UiText variant="bodySmall" color={colors.textMuted} style={{ textAlign: 'center' }}>
        {t('uploadDocument.review.tapToEnlarge')}
      </UiText>

      {/* Pushes the action bar to the bottom of the viewport so Continue can
          never end up below the fold. */}
      <View style={{ flex: 1, minHeight: spacing.md }} />

      <View testID="kyc.review.footer">{footer}</View>

      {zoomed != null ? (
        <DocumentViewer
          items={sides.map((side) => ({
            id: side.id,
            label: side.label,
            source: { uri: side.uri },
            onRetake: side.onRetake,
            retakeLabel: copy.redoSide(side.id),
            retakeDisabled: isBusy,
            warn: side.problem,
          }))}
          initialIndex={zoomed}
          // The card follows the viewer, so it shows the side last looked at.
          onIndexChange={(i) => showSide(sides[i]?.id ?? 'front')}
          onClose={() => setZoomed(null)}
        />
      ) : null}
    </View>
  );
}
