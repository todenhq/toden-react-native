import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

import { FIXED_TEXTS } from '../i18n/fixed';
import { defaultText } from '../i18n/translate';
import { viewLargerLabel } from '../components/documentReviewCopy';

// Every captured or chosen document photo is shown back the same way (user,
// 2026-12-09): as a card (DocumentTile), and tapping it opens one viewer
// (DocumentViewer) to zoom, move, turn and close. The selfie review keeps its
// own window design; a PDF keeps its file preview.

const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');

describe('every document preview uses the tile and the viewer', () => {
  const SITES: Array<[string, RegExp]> = [
    // The ID review, single and two-sided (multi-ID runs the same step).
    ['components/DocumentReviewSide.tsx', /<DocumentTile\b/],
    ['components/DocumentReview.tsx', /<DocumentViewer\b/],
    // The two-sided flow's front, before the back is taken.
    ['screens/document/DocImage.tsx', /<DocumentPreview\b/],
    // Proof of address, supporting documents (and any slot drawn by
    // BusinessDocumentSlot) and company documents: the uploaded page, which
    // draws a photo with DocumentPreview.
    ['components/UploadedDocumentPage.tsx', /<DocumentPreview\b/],
    // One uploaded card for all three (components/UploadedDocumentCard, 2026-12-12).
    ['components/UploadedDocumentCard.tsx', /<UploadedDocumentPage\b/],
    ['screens/PoaUploadedCard.tsx', /<UploadedDocumentCard\b/],
    ['screens/SupportingDocumentCard.tsx', /<UploadedDocumentCard\b/],
    ['screens/BusinessDocumentSlot.tsx', /<UploadedDocumentPage\b/],
    ['screens/business-documents/DocumentUploadCard.tsx', /<UploadedDocumentCard\b/],
    // The entrance photo, as picked and on the address review.
    ['screens/address/EntranceDropzone.tsx', /<DocumentPreview\b/],
    ['screens/address/ReviewEntranceThumbs.tsx', /<DocumentViewer\b/],
  ];

  it.each(SITES)('%s', (rel, pattern) => {
    expect(read(rel)).toMatch(pattern);
  });

  it('draws no bare picture of a picked document any more', () => {
    for (const rel of [
      'screens/document/DocImage.tsx',
      'screens/PoaUploadedCard.tsx',
      'screens/BusinessDocumentSlot.tsx',
      'screens/business-documents/DocumentUploadCard.tsx',
      'screens/address/EntranceDropzone.tsx',
      'components/DocumentReviewSide.tsx',
      'components/UploadedDocumentPage.tsx',
    ]) {
      expect({ rel, image: /<Image\b/.test(read(rel)) }).toEqual({ rel, image: false });
    }
  });

  it('retired the old enlarged view and its chips over the photo', () => {
    expect(existsSync(join(__dirname, '..', 'components/DocumentReviewZoom.tsx'))).toBe(false);
    const side = read('components/DocumentReviewSide.tsx');
    expect(side).not.toMatch(/maximize|<Chip\b/);
  });

  it('keeps a PDF as its file preview', () => {
    // The page's view (lib/restoredMedia.ts uploadedPageView): a photo only when it is not a PDF.
    expect(read('components/UploadedDocumentPage.tsx')).toMatch(/view\.kind === 'photo'/);
    expect(read('components/UploadedDocumentPage.tsx')).toMatch(/view\.kind === 'pdf'/);
  });

  it('leaves the selfie review to its own window', () => {
    for (const rel of ['screens/liveness/LivenessReview.tsx', 'screens/liveness/SelfiePreview.tsx']) {
      expect(read(rel)).not.toMatch(/DocumentTile|DocumentPreview|DocumentViewer/);
    }
  });
});

describe('the tile', () => {
  const tile = read('components/DocumentTile.tsx');

  it('is the picture, filling the card, with its name above and no chip on it', () => {
    expect(tile).toContain('resizeMode="cover"');
    expect(tile).toContain('aspectRatio: aspect');
    expect(tile).toMatch(/label \? \(\s*<UiText/);
  });

  it('is one tappable card, announced by what it does', () => {
    expect(tile).toContain('accessibilityRole="imagebutton"');
    expect(tile).toContain('accessibilityLabel={accessibilityLabel}');
    expect(viewLargerLabel('Front', undefined, 'en', 'front')).toBe('View the front larger');
    expect(viewLargerLabel('Back', undefined, 'en', 'back')).toBe('View the back larger');
    expect(viewLargerLabel('Bank statement')).toBe('View the bank statement larger');
    expect(viewLargerLabel('NIN slip')).toBe('View the NIN slip larger');
    // Another language keeps the name as it is written.
    expect(viewLargerLabel('Kontoauszug', (k, v) => `${k}:${v?.item}`, 'de')).toBe('uploadDocument.viewer.viewLarger:Kontoauszug');
  });

  it('caps its corner at the workflow’s', () => {
    expect(tile).toMatch(/cardCorner\(cardWidth \?\? 0, \(width \?\? 320\) < 72 \? radius\.xs : radius\.sm, rounded\)/);
  });

  it('wears the selfie’s ring in four parts', () => {
    expect(tile).toContain('tileRingPath(');
    expect(tile).toContain('strokeDasharray={path.dasharray}');
  });

  it('sweeps light once, on the native driver, and never with reduced motion', () => {
    expect(tile).toContain('AccessibilityInfo.isReduceMotionEnabled()');
    expect(tile).toMatch(/if \(!alive \|\| reduced\) return;/);
    expect(tile).toMatch(/duration: SWEEP_MS,[\s\S]*?useNativeDriver: true/);
  });
});

describe('the viewer', () => {
  const viewer = read('components/DocumentViewer.tsx');

  it('is the crop screen’s family: its stage, glass, bar layout and rotate glyph', () => {
    expect(viewer).toContain("import { CROPPER_STAGE } from './DocumentCropper';");
    expect(viewer).toContain('IMMERSIVE_GLASS');
    expect(viewer).toMatch(/from '\.\.\/capture\/immersiveLayout'/);
    expect(viewer).toContain('icon="refresh"');
  });

  it('labels every control for a screen reader', () => {
    for (const key of [
      'common.close',
      'uploadDocument.viewer.zoomIn',
      'uploadDocument.viewer.zoomOut',
      'uploadDocument.viewer.rotate',
      'uploadDocument.viewer.fit',
    ]) {
      expect(viewer).toContain(`t('${key}')`);
    }
    expect(viewer).toContain('accessibilityViewIsModal');
    // The Front / Back tab is SegmentedTabs, a tab list of tabs (see the review below).
    expect(viewer).toContain("accessibilityLabel={t('uploadDocument.review.sides')}");
  });

  it('has Close at the top’s end, the title centred by an empty slot at its start', () => {
    const bar = viewer.slice(viewer.indexOf('styles.topBar'), viewer.indexOf('</View>', viewer.indexOf('styles.topBar')));
    expect(bar.indexOf('styles.topSlot')).toBeGreaterThan(-1);
    expect(bar.indexOf('styles.topSlot')).toBeLessThan(bar.indexOf('{item.label}'));
    expect(bar.indexOf('{item.label}')).toBeLessThan(bar.indexOf('testID="kyc.viewer.close"'));
    // Laid out in the flow's direction, so a right-to-left language mirrors it.
    expect(viewer).toMatch(/<FlowDirection>/);
    expect(viewer).not.toMatch(/left: SIDE_MARGIN|right: SIDE_MARGIN/);
  });

  it('switches between front and back with the sliding tab, and turns the picture over', () => {
    expect(viewer).toMatch(/items\.length > 1 \? \(\s*<View style=\{styles\.switchRow\}>\s*<SegmentedTabs/);
    expect(viewer).toContain('tone="glass"');
    expect(viewer).toContain("useCardFlip(faceIndex === 1 ? 'back' : 'front')");
    expect(viewer).toContain("faceStyle(i === 1 ? 'back' : 'front')");
    expect(viewer).not.toMatch(/function SideSwitch/);
  });

  it('goes back to fit and upright before it turns over', () => {
    const show = viewer.slice(viewer.indexOf('const show = (next: number)'), viewer.indexOf('const showRef'));
    expect(show).toContain('timing(zoom, MIN_ZOOM)');
    expect(show).toContain('timing(rotation, upright)');
    expect(show).toMatch(/if \(finished\) settled\(\);/);
    expect(show).toContain('setFaceIndex(next)');
  });

  it('leaves a drag to the picture: no side switch on a swipe, as on web and Flutter', () => {
    expect(viewer).not.toMatch(/'swipe'|swipeTarget|flick/i);
  });

  it('only turns the picture on screen: the stored photo is never touched', () => {
    expect(viewer).not.toMatch(/rotateImage|cropImage|mediaCompress/);
    expect(viewer).toMatch(/rotation\.interpolate\(\{ inputRange: \[0, 360\]/);
    expect(viewer).toContain('{ rotate: shownTurn }');
  });

  it('pinches, double taps, moves and closes on a drag down, through the geometry', () => {
    expect(viewer).toContain('PanResponder.create(');
    expect(viewer).toContain('rubberZoom(');
    expect(viewer).toContain('isDoubleTap(');
    expect(viewer).toContain('shouldDismiss(');
    expect(viewer).toContain('clampPan(');
  });

  it('moves on the native driver and respects reduced motion', () => {
    expect(viewer).not.toMatch(/useNativeDriver: false/);
    expect(viewer).toContain('useReduceMotion()');
    expect(viewer).toMatch(/if \(reduceMotion\) \{\s*rotation\.setValue/);
  });

  it('adds no gesture or animation library to the SDK', () => {
    const pkg = JSON.parse(read('../package.json')) as {
      dependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
    };
    const all = { ...pkg.dependencies, ...pkg.peerDependencies };
    expect(all['react-native-gesture-handler']).toBeUndefined();
    expect(all['react-native-reanimated']).toBeUndefined();
  });
});

describe('the card turning over', () => {
  const flip = read('components/useCardFlip.ts');
  const ghost = read('components/viewfinder/DocumentGhost.tsx');
  const tile = read('components/DocumentTile.tsx');

  it('is the capture flow’s turn-over: the same length, curve and perspective', () => {
    for (const source of [flip, ghost]) {
      expect(source).toContain('Easing.bezier(...FLIP_CURVE)');
      expect(source).toContain('{ perspective: FLIP_PERSPECTIVE }');
    }
    expect(ghost).toContain('duration: FLIP_MS,');
    expect(flip).toContain('flipDuration(from, to, reduceMotion)');
    // A tab turns the guide's way in every language: the guide does not mirror.
    expect(flip).toContain('sign ?? TAB_TURN');
    expect(flip).not.toMatch(/rtl|useFlowLanguage/);
  });

  it('turns on the native driver, its back face hidden, and cross-fades with reduced motion', () => {
    expect(flip).toContain('useNativeDriver: true');
    expect(flip).not.toMatch(/useNativeDriver: false/);
    expect(flip).toContain("backfaceVisibility: 'hidden'");
    expect(flip).toMatch(/if \(reduceMotion\) return \{ opacity: progress\.interpolate\(crossfadeTrack\(side\)\) \};/);
  });

  it('turns the tile’s card inside its ring, which stays still', () => {
    expect(tile).toContain('backSource ? (\n            <TurningFaces');
    expect(tile).toContain('const faceStyle = useCardFlip(face, turn);');
    // The ring is drawn outside the pressed, turning card.
    expect(tile.indexOf('<CardRing')).toBeLessThan(tile.indexOf('<AnimatedPressable'));
  });
});

describe('the review', () => {
  const review = read('components/DocumentReview.tsx');
  const card = read('components/DocumentReviewSide.tsx');
  const tabs = read('components/SegmentedTabs.tsx');

  it('shows one card, the tab above it for two sides, the plain caption for one', () => {
    expect(review.match(/<DocumentReviewCard\b/g)?.length).toBe(1);
    expect(card.match(/<DocumentTile\b/g)?.length).toBe(1);
    expect(card).toContain('{twoSided ? (');
    expect(card).toContain('<SegmentedTabs');
    expect(card).toContain('label={twoSided ? null : front.label}');
    expect(card).toContain('backSource={back ? { uri: back.uri } : null}');
  });

  it('turns over on a flick across the card, the way the finger went, a tap still opening the viewer', () => {
    expect(card).toContain('onMoveShouldSetPanResponder: (_e, g) => latest.current.twoSided && claimsFlick(g.dx, g.dy)');
    expect(card).not.toContain('onStartShouldSetPanResponder');
    expect(card).toContain('const to = flickTarget(g.dx, latest.current.shown, latest.current.rtl);');
    expect(card).toContain('if (!to) return;');
    expect(card).toContain('latest.current.onShow(to, flickSign(g.dx, to));');
    expect(card).toContain('{...(twoSided ? flick.panHandlers : null)}');
    expect(card).toContain('turn={turn}');
    expect(review).toContain('onShow={showSide}');
    expect(read('components/DocumentTile.tsx')).toContain('useCardFlip(face, turn)');
  });

  it('retakes the side shown, and says which', () => {
    expect(card).toContain('testID={`kyc.review.retake.${side.id}`}');
    expect(card).toContain('{twoSided ? copy.redoSide(side.id) : copy.redo}');
  });

  it('marks a side with a problem and opens on it', () => {
    expect(review).toContain('reviewSideFor(problemSides, twoSided)');
    expect(review).toContain('reviewSideFor(problemSides, twoSided, current)');
    expect(card).toContain('warn: s.problem');
    expect(read('screens/DocumentCaptureStep.tsx')).toContain('problemSides={captureProblems ? [...new Set(captureProblems.map((p) => p.side))] : undefined}');
  });

  it('opens the viewer on the side shown and follows the side last looked at', () => {
    expect(review).toContain('onZoom={() => setZoomed(shownIndex)}');
    expect(review).toContain("onIndexChange={(i) => showSide(sides[i]?.id ?? 'front')}");
  });

  it('has a tab list whose pill slides on the native driver and whose tabs say they are selected', () => {
    expect(tabs).toContain('accessibilityRole="tablist"');
    expect(tabs).toContain('accessibilityRole="tab"');
    expect(tabs).toContain('accessibilityState={{ selected }}');
    expect(tabs).toMatch(/duration: TAB_SLIDE_MS,[\s\S]*?useNativeDriver: true/);
    expect(tabs).toContain('translateX: position.interpolate(tabIndicatorTrack(');
    expect(tabs).not.toMatch(/useNativeDriver: false/);
    // Never rounder than the workflow on a step.
    expect(tabs).toContain('const trackRadius = glass ? radius.full : radius.sm;');
  });
});

describe('the new words', () => {
  it('are fixed texts in UK English with no em dash', () => {
    const NEW = {
      'uploadDocument.viewer.viewLarger': 'View the {item} larger',
      'uploadDocument.viewer.viewFront': 'View the front larger',
      'uploadDocument.viewer.viewBack': 'View the back larger',
      'uploadDocument.viewer.zoomIn': 'Zoom in',
      'uploadDocument.viewer.zoomOut': 'Zoom out',
      'uploadDocument.viewer.rotate': 'Rotate',
      'uploadDocument.viewer.fit': 'Fit to screen',
      'uploadDocument.review.sides': 'Side of the document',
      'uploadDocument.review.sideProblem': '{side}, needs a new photo',
    };
    for (const [key, text] of Object.entries(NEW)) {
      expect(FIXED_TEXTS[key]).toBe(text);
      expect(text).not.toContain('—');
    }
    expect(defaultText('uploadDocument.viewer.fit')).toBe('Fit to screen');
  });
});
