import React, { useMemo, useRef } from 'react';
import { PanResponder, Pressable, View } from 'react-native';

import { useTheme } from './runtime';
import { Icon } from './Icon';
import { UiText } from './Typography';
import { DocumentTile } from './DocumentTile';
import { SegmentedTabs } from './SegmentedTabs';
import { viewLargerLabel, type DocumentReviewCopy } from './documentReviewCopy';
import { claimsFlick, flickSign, flickTarget, isFlick, type CardFace } from '../lib/cardFlip';
import { logControl, logKey } from '../lib/click-log';
import { tapHaptic } from '../services/haptics';
import { useText } from '../i18n/useText';
import { useFlowLanguage } from '../i18n/useFlowLanguage';
import { spacing } from '../config/theme';

// ─── The review's one card ────────────────────────────────────────────────────
//
// Split from DocumentReview.tsx so each file stays readable. Mirrors the
// Flutter SDK's document_review_side.dart.
//
// One card for the document (DocumentTile), the full width of the column
// (user, 2026-12-09: "keep one and add the tab"). A two-sided document has a
// Front / Back tab above it in place of the caption (SegmentedTabs): its pill
// slides to the side tapped and the card turns over to it. A side whose photo
// has a problem carries a small warning dot on its tab. One-sided documents
// keep their plain caption and no tab. Tapping the card opens the viewer on
// the side shown; flicking it across turns it over, the way the finger went:
// to the left shows the back and to the right the front, mirrored in a
// right-to-left language, and a flick towards the side shown does nothing
// (lib/cardFlip.ts claimsFlick / isFlick / flickTarget / flickSign), as on
// web and Flutter. A flick only takes
// the touch once the finger is clearly moving across, so a tap still opens
// the viewer and a vertical drag still scrolls the page.
//
// Retake is a named button under the card, for the side shown ("Retake
// back"): an icon-only control floating on an image reads as decoration on a
// phone, where there is no hover to reveal what it does.

export interface ReviewSide {
  /** 'front' | 'back', also the testID suffix. */
  id: CardFace;
  label: string;
  uri: string;
  onRetake?: () => void;
  /** The capture check found a problem with this side's photo. */
  problem?: boolean;
}

export function DocumentReviewCard({
  sides,
  shown,
  onShow,
  turn,
  aspect,
  width,
  isBusy,
  busyOverlay,
  onZoom,
  copy,
}: {
  /** The front, and the back when the document has one. */
  sides: readonly ReviewSide[];
  /** The side up. */
  shown: CardFace;
  /** The tab, or a flick turning it [turn] way, chose a side. */
  onShow: (side: CardFace, turn?: 1 | -1) => void;
  /** Which way the card turns (lib/cardFlip.ts): the tab's when absent. */
  turn?: 1 | -1;
  aspect: number;
  /** The card's width, its ring included (DocumentReview's layout). Fills the column when absent. */
  width?: number;
  isBusy: boolean;
  busyOverlay?: React.ReactNode;
  onZoom: () => void;
  /** The review's words for the capture mode (documentReviewCopy). */
  copy: DocumentReviewCopy;
}): React.ReactElement | null {
  const { colors } = useTheme();
  const t = useText();
  const { code: language, rtl } = useFlowLanguage();
  const front = sides[0];
  const back = sides.length > 1 ? sides[1] : undefined;

  // A flick across the card turns it to the other side. The handlers are made
  // once, so they read the side shown through a ref.
  const latest = useRef({ shown, onShow, twoSided: back != null, rtl });
  latest.current = { shown, onShow, twoSided: back != null, rtl };
  const flick = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => latest.current.twoSided && claimsFlick(g.dx, g.dy),
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_e, g) => {
          if (!isFlick(g.dx, g.dy, g.vx)) return;
          const to = flickTarget(g.dx, latest.current.shown, latest.current.rtl);
          if (!to) return;
          tapHaptic();
          latest.current.onShow(to, flickSign(g.dx, to));
        },
      }),
    [],
  );

  if (!front) return null;
  const side: ReviewSide = back && shown === 'back' ? back : front;
  const index = side === back ? 1 : 0;
  const twoSided = back != null;

  return (
    <View style={width != null ? { width, alignSelf: 'center' } : undefined}>
      {twoSided ? (
        <View style={{ marginBottom: spacing.sm }}>
          <SegmentedTabs
            testID="kyc.review.side"
            tabs={sides.map((s) => ({
              id: s.id,
              label: s.label,
              warn: s.problem,
              accessibilityLabel: s.problem ? t('uploadDocument.review.sideProblem', { side: s.label }) : s.label,
            }))}
            index={index}
            onChange={(i) => {
              tapHaptic();
              onShow(sides[i]?.id ?? 'front');
            }}
            accessibilityLabel={t('uploadDocument.review.sides')}
          />
        </View>
      ) : null}

      <View testID="kyc.review.flick" {...(twoSided ? flick.panHandlers : null)}>
      <DocumentTile
        testID="kyc.review.card"
        source={{ uri: front.uri }}
        backSource={back ? { uri: back.uri } : null}
        face={side.id}
        turn={turn}
        aspect={aspect}
        width={width}
        // A one-sided document keeps its plain caption; two sides have the tab.
        label={twoSided ? null : front.label}
        onPress={onZoom}
        accessibilityLabel={viewLargerLabel(side.label, t, language, side.id)}
        busyOverlay={busyOverlay}
      />
      </View>

      {/* Retake as a LABELLED control, not an icon on the photo, for the
          side shown. The web version hid it under the image and revealed it
          on hover; a phone has no hover, so that became a small unlabelled
          circle people did not read as a button. */}
      <Pressable
        testID={`kyc.review.retake.${side.id}`}
        onPress={isBusy || !side.onRetake ? undefined : () => {
          if (copy.replaces) logControl('document.replace', 'Replace');
          else logKey('common.retake');
          side.onRetake?.();
        }}
        disabled={isBusy}
        accessibilityRole="button"
        accessibilityLabel={copy.redoAccessibility(side.id)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 44, // a full touch target
          paddingVertical: 4,
          opacity: isBusy ? 0.4 : 1,
        }}>
        <Icon name="refresh" size={14} color={colors.primary} />
        <View style={{ width: 6 }} />
        <UiText variant="bodySmall" color={colors.primary} style={{ flexShrink: 1 }}>
          {twoSided ? copy.redoSide(side.id) : copy.redo}
        </UiText>
      </Pressable>
    </View>
  );
}
