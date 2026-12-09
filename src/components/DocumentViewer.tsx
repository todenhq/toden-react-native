import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type ImageSourcePropType,
  type LayoutChangeEvent,
} from 'react-native';
import { initialWindowMetrics } from 'react-native-safe-area-context';

import { radius } from '../config/theme';
import {
  BOTTOM_OFFSET,
  CAPTION_GAP,
  CAPTION_LINE_HEIGHT,
  GUIDE_GAP_ABOVE_CONTROLS,
  SIDE_BUTTON_SIZE,
  SIDE_MARGIN,
  TOP_BAR_GAP,
  TOP_BAR_HEIGHT,
  TOP_BAR_OFFSET,
} from '../capture/immersiveLayout';
import {
  clampPan,
  clampZoom,
  containSize,
  dismissOpacity,
  doubleTapZoom,
  isDoubleTap,
  MAX_ZOOM,
  MIN_ZOOM,
  panBounds,
  pinchOf,
  RETURN_SPRING,
  rubberPan,
  rubberZoom,
  SETTLE_SPRING,
  shouldDismiss,
  shownSize,
  stepZoom,
  turnDegrees,
  turnFitScale,
  zoomAbout,
  DISMISS_MS,
  TURN_MS,
  ZOOM_MS,
  type Point,
  type Size,
} from '../lib/documentViewerGeometry';
import { tapHaptic } from '../services/haptics';
import { FlowDirection } from '../i18n/FlowLanguageRoot';
import { useText } from '../i18n/useText';
import { CROPPER_STAGE } from './DocumentCropper';
import { Icon, type IconName } from './Icon';
import { SegmentedTabs } from './SegmentedTabs';
import { useCardFlip } from './useCardFlip';
import { useReduceMotion } from './StaggerIn';
import { UiText } from './Typography';
import { IMMERSIVE_GLASS } from './viewfinder/immersiveGlass';

// ─── The document viewer ──────────────────────────────────────────────────────
//
// A captured document, full screen, to check that it reads: pinch, double tap
// or + and - to zoom (fit to 5x), drag to move a zoomed picture, Rotate to
// turn it a quarter at a time, Fit to go back. View only: nothing here changes
// the photo that is kept or uploaded. Swipe down (at fit) or Close, at the
// top's end (the right; the left in a right-to-left language), to leave.
//
// With two sides, a Front / Back tab under the title (SegmentedTabs, its pill
// sliding) turns the document over, as the review's card and the capture
// flow's sample turn over (useCardFlip, lib/cardFlip.ts): the picture goes
// back to fit and upright first, then turns. Only the tab turns it here: a
// drag is the picture's (moving it, or down to close), as on web and Flutter.
//
// It is the crop screen's family (DocumentCropper): the same black stage, the
// same dark glass round buttons with a caption under each, the same top bar,
// bottom bar and 8 point rhythm (capture/immersiveLayout.ts), so checking a
// photo and cropping one feel like one tool.
//
// The gestures are a PanResponder, as the cropper's are (this SDK carries no
// gesture or animation library), and the picture moves on the native driver:
// a finger writes the values, a let-go springs them into bounds. The bounds,
// the refit after a turn and when a drag closes are lib/documentViewerGeometry.

export interface ViewerItem {
  /** Stable id ('front', 'back'), also the testID suffix. */
  id: string;
  /** The title, and the switch's segment ("Front"). */
  label: string;
  source: ImageSourcePropType;
  /** Retake or replace this side, from the viewer. */
  onRetake?: () => void;
  retakeLabel?: string;
  retakeDisabled?: boolean;
  /** This side's photo has a problem: a dot on its tab. */
  warn?: boolean;
}

/** The viewer runs edge to edge, so it clears the status bar and home indicator itself (as the cropper does). */
function safeInsets(): { top: number; bottom: number } {
  const sa = initialWindowMetrics?.insets;
  if (Platform.OS === 'android') return { top: StatusBar.currentHeight ?? sa?.top ?? 24, bottom: sa?.bottom ?? 0 };
  return { top: sa?.top || 47, bottom: sa?.bottom ?? 34 };
}

/** A strong ease-out for anything that moves without a finger on it. */
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

type Mode = 'idle' | 'pending' | 'pinch' | 'pan' | 'dismiss' | 'none';

/** A finger has moved this far before a drag is a drag and not a tap. */
const DRAG_SLOP = 6;

export function DocumentViewer({
  items,
  initialIndex = 0,
  onIndexChange,
  onClose,
}: {
  items: ViewerItem[];
  initialIndex?: number;
  /** The tab chose another side. */
  onIndexChange?: (index: number) => void;
  onClose: () => void;
}): React.ReactElement | null {
  const t = useText();
  const reduceMotion = useReduceMotion();
  const insets = useMemo(safeInsets, []);
  const [index, setIndex] = useState(Math.min(Math.max(0, initialIndex), Math.max(0, items.length - 1)));
  const item = items[index];
  // The side the picture shows: it follows the tab once the picture is back
  // at fit, and the card turns over to it.
  const [faceIndex, setFaceIndex] = useState(index);
  const twoFaces = items.length === 2;
  const faceStyle = useCardFlip(faceIndex === 1 ? 'back' : 'front');
  const shownItem = items[faceIndex] ?? item;

  // The stage's size, and each picture's own (for the bounds of a zoomed move).
  const [stage, setStage] = useState<Size>({ width: 0, height: 0 });
  const [sizes, setSizes] = useState<Record<string, Size>>({});
  const image = shownItem ? sizes[shownItem.id] ?? null : null;
  const stageRef = useRef<View>(null);
  const stageOrigin = useRef<Point>({ x: 0, y: 0 });

  // What the picture shows, as animated values; their latest values mirrored
  // in refs (listeners, so a let-go mid-animation starts from where it is).
  const zoom = useRef(new Animated.Value(1)).current;
  const turnScale = useRef(new Animated.Value(1)).current;
  const rotation = useRef(new Animated.Value(0)).current;
  const panX = useRef(new Animated.Value(0)).current;
  const panY = useRef(new Animated.Value(0)).current;
  const dismissY = useRef(new Animated.Value(0)).current;
  // The transform's parts, made once so a render never rebuilds them under a running animation.
  const shownY = useRef(Animated.add(panY, dismissY)).current;
  const shownScale = useRef(Animated.multiply(zoom, turnScale)).current;
  const shownTurn = useRef(rotation.interpolate({ inputRange: [0, 360], outputRange: ['0deg', '360deg'] })).current;
  const now = useRef({ zoom: 1, x: 0, y: 0, turnScale: 1 });
  const turnsRef = useRef(0);
  // The zoom as the buttons see it: written when a zoom settles, never per frame.
  const [shownZoom, setShownZoom] = useState(1);

  useEffect(() => {
    const ids = [
      zoom.addListener(({ value }) => (now.current.zoom = value)),
      panX.addListener(({ value }) => (now.current.x = value)),
      panY.addListener(({ value }) => (now.current.y = value)),
      turnScale.addListener(({ value }) => (now.current.turnScale = value)),
    ];
    return () => {
      zoom.removeListener(ids[0]!);
      panX.removeListener(ids[1]!);
      panY.removeListener(ids[2]!);
      turnScale.removeListener(ids[3]!);
    };
  }, [zoom, panX, panY, turnScale]);

  const contained = containSize(image, stage);
  const geometry = useRef({ contained, stage });
  geometry.current = { contained, stage };

  /** How far a picture at [z] may move, at the current turn. */
  const boundsAt = (z: number): Point => {
    const { contained: c, stage: s } = geometry.current;
    return panBounds(shownSize(c, turnsRef.current, z * turnFitScale(c, s, turnsRef.current)), s);
  };

  const stopAll = () => {
    zoom.stopAnimation();
    panX.stopAnimation();
    panY.stopAnimation();
  };

  /** Moves the zoom and the picture to a place, by a curve (no finger) or a spring (a let-go). */
  const settleTo = (z: number, pan: Point, how: 'timing' | 'spring' = 'timing') => {
    setShownZoom(z);
    if (reduceMotion) {
      zoom.setValue(z);
      panX.setValue(pan.x);
      panY.setValue(pan.y);
      return;
    }
    const run = (value: Animated.Value, toValue: number) =>
      how === 'spring'
        ? Animated.spring(value, { toValue, ...SETTLE_SPRING, useNativeDriver: true })
        : Animated.timing(value, { toValue, duration: ZOOM_MS, easing: EASE_OUT, useNativeDriver: true });
    Animated.parallel([run(zoom, z), run(panX, pan.x), run(panY, pan.y)]).start();
  };

  /** Back to fit, the way up it is. */
  const fit = () => settleTo(MIN_ZOOM, { x: 0, y: 0 });

  const zoomBy = (direction: 1 | -1) => {
    const from = now.current.zoom;
    const to = stepZoom(from, direction);
    settleTo(to, clampPan(zoomAbout({ x: now.current.x, y: now.current.y }, { x: 0, y: 0 }, from, to), boundsAt(to)));
  };

  // ── Rotate: a quarter clockwise each press, view only ──────────────────────
  const rotate = () => {
    tapHaptic();
    const next = turnsRef.current + 1;
    turnsRef.current = next;
    const scale = turnFitScale(geometry.current.contained, geometry.current.stage, next);
    setShownZoom(MIN_ZOOM);
    if (reduceMotion) {
      rotation.setValue(turnDegrees(next));
      turnScale.setValue(scale);
      zoom.setValue(MIN_ZOOM);
      panX.setValue(0);
      panY.setValue(0);
      return;
    }
    const timing = (value: Animated.Value, toValue: number) =>
      Animated.timing(value, { toValue, duration: TURN_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    stopAll();
    Animated.parallel([
      timing(rotation, turnDegrees(next)),
      timing(turnScale, scale),
      timing(zoom, MIN_ZOOM),
      timing(panX, 0),
      timing(panY, 0),
    ]).start();
  };

  // A new picture or a new stage: the turn's refit follows (a turned picture
  // stays turned through a resize; a switch starts the other side fresh).
  useEffect(() => {
    turnScale.setValue(turnFitScale(contained, stage, turnsRef.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contained.width, contained.height, stage.width, stage.height]);

  // ── Front / Back: back to fit and upright, then over ───────────────────
  const show = (next: number) => {
    if (next === index || next < 0 || next >= items.length) return;
    tapHaptic();
    setIndex(next);
    onIndexChange?.(next);
    const atRest =
      turnsRef.current === 0 &&
      Math.abs(now.current.zoom - MIN_ZOOM) < 0.01 &&
      Math.abs(now.current.x) < 0.5 &&
      Math.abs(now.current.y) < 0.5;
    const settled = () => {
      turnsRef.current = 0;
      rotation.setValue(0);
      turnScale.setValue(1);
      setShownZoom(MIN_ZOOM);
      setFaceIndex(next);
    };
    stopAll();
    rotation.stopAnimation();
    turnScale.stopAnimation();
    if (atRest || reduceMotion) {
      zoom.setValue(MIN_ZOOM);
      panX.setValue(0);
      panY.setValue(0);
      return settled();
    }
    // Upright by the shorter way round: a whole turn looks the same as none.
    const upright = turnDegrees(Math.round(turnsRef.current / 4) * 4);
    const timing = (value: Animated.Value, toValue: number) =>
      Animated.timing(value, { toValue, duration: ZOOM_MS, easing: EASE_OUT, useNativeDriver: true });
    Animated.parallel([
      timing(rotation, upright),
      timing(turnScale, 1),
      timing(zoom, MIN_ZOOM),
      timing(panX, 0),
      timing(panY, 0),
    ]).start(({ finished }) => {
      if (finished) settled();
    });
  };

  // ── Closing ────────────────────────────────────────────────────────────────
  const closing = useRef(false);
  // Read through a ref: the gesture handlers are made once.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    onCloseRef.current();
  };
  const dismissByDrag = () => {
    if (closing.current) return;
    if (reduceMotion) return close();
    Animated.timing(dismissY, {
      toValue: Math.max(geometry.current.stage.height, 400),
      duration: DISMISS_MS,
      easing: EASE_OUT,
      useNativeDriver: true,
    }).start(() => close());
  };

  // ── The gestures ───────────────────────────────────────────────────────────
  const gesture = useRef({
    mode: 'idle' as Mode,
    startZoom: 1,
    startPan: { x: 0, y: 0 } as Point,
    startDistance: 1,
    startCentre: { x: 0, y: 0 } as Point,
    /** The drag's dx/dy when a one-finger move was (re)anchored. */
    anchor: { x: 0, y: 0 } as Point,
    lastFocal: { x: 0, y: 0 } as Point,
    lastTap: null as { time: number; x: number; y: number } | null,
  });

  /** A touch in page points → measured from the stage's centre, as the picture's move is. */
  const fromCentre = (p: Point): Point => ({
    x: p.x - stageOrigin.current.x - geometry.current.stage.width / 2,
    y: p.y - stageOrigin.current.y - geometry.current.stage.height / 2,
  });

  const touchesOf = (e: GestureResponderEvent): Point[] =>
    (e.nativeEvent.touches ?? []).map((tch) => ({ x: tch.pageX, y: tch.pageY }));

  const startPinch = (a: Point, b: Point) => {
    const g = gesture.current;
    const p = pinchOf(a, b);
    g.mode = 'pinch';
    g.startZoom = now.current.zoom;
    g.startPan = { x: now.current.x, y: now.current.y };
    g.startDistance = Math.max(p.distance, 1);
    g.startCentre = fromCentre(p.centre);
    g.lastFocal = g.startCentre;
  };

  const anchorPan = (dx: number, dy: number) => {
    const g = gesture.current;
    g.mode = 'pan';
    g.startPan = { x: now.current.x, y: now.current.y };
    g.anchor = { x: dx, y: dy };
  };

  const settleGesture = () => {
    const g = gesture.current;
    if (g.mode === 'pinch' || g.mode === 'pan') {
      const z = clampZoom(now.current.zoom);
      // A pinch let go past a bound comes back about the point it was pinched at.
      const pan =
        z !== now.current.zoom
          ? zoomAbout({ x: now.current.x, y: now.current.y }, g.lastFocal, now.current.zoom, z)
          : { x: now.current.x, y: now.current.y };
      settleTo(z, z === MIN_ZOOM ? { x: 0, y: 0 } : clampPan(pan, boundsAt(z)), 'spring');
    }
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          stopAll();
          dismissY.stopAnimation();
          const touches = touchesOf(e);
          if (touches.length >= 2) startPinch(touches[0]!, touches[1]!);
          else gesture.current.mode = 'pending';
        },
        onPanResponderMove: (e, g) => {
          const state = gesture.current;
          const touches = touchesOf(e);
          if (touches.length >= 2) {
            if (state.mode !== 'pinch') startPinch(touches[0]!, touches[1]!);
            const p = pinchOf(touches[0]!, touches[1]!);
            const focal = fromCentre(p.centre);
            const z = rubberZoom(state.startZoom * (p.distance / state.startDistance));
            // The point under the fingers stays under them, and the fingers moving together move the picture.
            const about = zoomAbout(state.startPan, state.startCentre, state.startZoom, z);
            const pan = { x: about.x + focal.x - state.startCentre.x, y: about.y + focal.y - state.startCentre.y };
            state.lastFocal = focal;
            zoom.setValue(z);
            panX.setValue(pan.x);
            panY.setValue(pan.y);
            return;
          }
          // One finger left after a pinch: carry on as a move from here.
          if (state.mode === 'pinch') anchorPan(g.dx, g.dy);
          if (state.mode === 'pending') {
            if (Math.hypot(g.dx, g.dy) < DRAG_SLOP) return;
            if (now.current.zoom > MIN_ZOOM + 0.01) anchorPan(g.dx, g.dy);
            else if (g.dy > Math.abs(g.dx)) state.mode = 'dismiss';
            else state.mode = 'none';
          }
          if (state.mode === 'pan') {
            const bounds = boundsAt(now.current.zoom);
            panX.setValue(rubberPan(state.startPan.x + g.dx - state.anchor.x, bounds.x));
            panY.setValue(rubberPan(state.startPan.y + g.dy - state.anchor.y, bounds.y));
          } else if (state.mode === 'dismiss') {
            dismissY.setValue(g.dy > 0 ? g.dy : g.dy * 0.2);
          }
        },
        onPanResponderRelease: (e, g) => {
          const state = gesture.current;
          if (state.mode === 'pending') {
            // A tap: the second of two zooms in at that point, or back to fit.
            const at = { time: Date.now(), x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
            if (isDoubleTap(state.lastTap, at)) {
              state.lastTap = null;
              const from = now.current.zoom;
              const to = doubleTapZoom(from);
              const focal = fromCentre(at);
              settleTo(to, to === MIN_ZOOM ? { x: 0, y: 0 } : clampPan(zoomAbout({ x: now.current.x, y: now.current.y }, focal, from, to), boundsAt(to)));
            } else {
              state.lastTap = at;
            }
          } else if (state.mode === 'dismiss') {
            if (shouldDismiss(g.dy, g.vy)) dismissByDrag();
            else if (reduceMotion) dismissY.setValue(0);
            else Animated.spring(dismissY, { toValue: 0, ...RETURN_SPRING, velocity: g.vy, useNativeDriver: true }).start();
          } else {
            state.lastTap = null;
            settleGesture();
          }
          state.mode = 'idle';
        },
        onPanResponderTerminate: () => {
          const state = gesture.current;
          if (state.mode === 'dismiss') dismissY.setValue(0);
          else settleGesture();
          state.mode = 'idle';
        },
      }),
    // The handlers read everything through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reduceMotion],
  );

  // The backdrop and the controls fade as the picture is dragged down.
  const backdropFor = useMemo(() => {
    const cache = new Map<number, Animated.AnimatedInterpolation<number>>();
    return (height: number) => {
      const h = Math.max(1, Math.round(height));
      let node = cache.get(h);
      if (!node) {
        node = dismissY.interpolate({ inputRange: [0, h], outputRange: [1, dismissOpacity(h, h)], extrapolate: 'clamp' });
        cache.set(h, node);
      }
      return node;
    };
  }, [dismissY]);

  const onStageLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setStage((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    stageRef.current?.measureInWindow((x, y) => {
      stageOrigin.current = { x, y };
    });
  };

  if (!item) return null;
  const atFit = shownZoom <= MIN_ZOOM + 0.01;
  const atMax = shownZoom >= MAX_ZOOM - 0.01;
  const backdrop = backdropFor(stage.height);

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
      <StatusBar barStyle="light-content" />
      {/* Its own window, so its own root in the flow's writing direction. The
          picture moves in physical points, so it never mirrors. */}
      <FlowDirection>
        <View testID="kyc.viewer" accessibilityViewIsModal style={styles.screen}>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.stageColour, { opacity: backdrop }]} />

          <Animated.View style={{ opacity: backdrop }}>
            {/* Top bar: an empty slot that keeps the title centred, the side's
                name, and Close at the end (user, 2026-12-09: "the close button
                should be at the right"). The row follows the flow's direction,
                so a right-to-left language has it on the left. */}
            <View style={[styles.topBar, { marginTop: insets.top + TOP_BAR_OFFSET }]}>
              <View style={styles.topSlot} />
              <UiText variant="bodyMedium" color={IMMERSIVE_GLASS.text} numberOfLines={1} accessibilityRole="header" style={styles.title}>
                {item.label}
              </UiText>
              <GlassButton testID="kyc.viewer.close" icon="close" label={t('common.close')} onPress={close} size={TOP_BAR_HEIGHT} />
            </View>
            {items.length > 1 ? (
              <View style={styles.switchRow}>
                <SegmentedTabs
                  testID="kyc.viewer.side"
                  tone="glass"
                  tabs={items.map((it) => ({
                    id: it.id,
                    label: it.label,
                    warn: it.warn,
                    accessibilityLabel: it.warn ? t('uploadDocument.review.sideProblem', { side: it.label }) : it.label,
                  }))}
                  index={index}
                  onChange={show}
                  accessibilityLabel={t('uploadDocument.review.sides')}
                />
              </View>
            ) : null}
          </Animated.View>

          <View ref={stageRef} style={styles.stage} onLayout={onStageLayout} {...responder.panHandlers}>
            {stage.width > 0 ? (
              // The move, zoom and turn are the picture's, whichever side is
              // up; the two sides turn over inside them (at fit, upright).
              <Animated.View
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width: stage.width,
                  height: stage.height,
                  transform: [
                    { translateX: panX },
                    { translateY: shownY },
                    { scale: shownScale },
                    { rotate: shownTurn },
                  ],
                }}
              >
                {(twoFaces ? items : shownItem ? [shownItem] : []).map((it, i) => {
                  const up = !twoFaces || i === faceIndex;
                  return (
                    <Animated.View
                      key={it.id}
                      pointerEvents="none"
                      accessibilityElementsHidden={!up}
                      importantForAccessibility={up ? 'auto' : 'no-hide-descendants'}
                      style={[StyleSheet.absoluteFill, twoFaces ? faceStyle(i === 1 ? 'back' : 'front') : null]}
                    >
                      <Animated.Image
                        testID={`kyc.viewer.image.${it.id}`}
                        source={it.source}
                        resizeMode="contain"
                        accessible={up}
                        accessibilityRole="image"
                        accessibilityLabel={it.label}
                        onLoad={(e) => {
                          const src = e.nativeEvent?.source;
                          if (src?.width && src?.height) {
                            const size = { width: src.width, height: src.height };
                            setSizes((prev) =>
                              prev[it.id]?.width === size.width && prev[it.id]?.height === size.height
                                ? prev
                                : { ...prev, [it.id]: size },
                            );
                          }
                        }}
                        style={{ width: stage.width, height: stage.height }}
                      />
                    </Animated.View>
                  );
                })}
              </Animated.View>
            ) : null}
          </View>

          <Animated.View style={{ opacity: backdrop, marginBottom: insets.bottom + BOTTOM_OFFSET }}>
            <View style={styles.bottomBar}>
              <CaptionedButton
                testID="kyc.viewer.zoomOut"
                icon="minus"
                label={t('uploadDocument.viewer.zoomOut')}
                disabled={atFit}
                onPress={() => zoomBy(-1)}
              />
              <CaptionedButton
                testID="kyc.viewer.zoomIn"
                icon="plus"
                label={t('uploadDocument.viewer.zoomIn')}
                disabled={atMax}
                onPress={() => zoomBy(1)}
              />
              <CaptionedButton
                testID="kyc.viewer.rotate"
                icon="refresh"
                label={t('uploadDocument.viewer.rotate')}
                hint={t('uploadDocument.crop.rotateHint')}
                onPress={rotate}
              />
              <CaptionedButton
                testID="kyc.viewer.fit"
                icon="minimize"
                label={t('uploadDocument.viewer.fit')}
                disabled={atFit}
                onPress={fit}
              />
            </View>
            {item.onRetake && item.retakeLabel ? (
              <Pressable
                testID={`kyc.viewer.retake.${item.id}`}
                onPress={() => {
                  if (item.retakeDisabled) return;
                  close();
                  item.onRetake?.();
                }}
                disabled={item.retakeDisabled}
                accessibilityRole="button"
                accessibilityLabel={item.retakeLabel}
                accessibilityState={{ disabled: !!item.retakeDisabled }}
                style={({ pressed }) => [
                  styles.glass,
                  styles.retake,
                  {
                    backgroundColor: pressed ? IMMERSIVE_GLASS.pressed : IMMERSIVE_GLASS.fill,
                    opacity: item.retakeDisabled ? 0.5 : 1,
                  },
                ]}
              >
                <Icon name="refresh" size={18} color={IMMERSIVE_GLASS.text} />
                <UiText variant="label" color={IMMERSIVE_GLASS.text} numberOfLines={1} style={styles.retakeText}>
                  {item.retakeLabel}
                </UiText>
              </Pressable>
            ) : null}
          </Animated.View>
        </View>
      </FlowDirection>
    </Modal>
  );
}

/** The cropper's round dark glass button. */
function GlassButton({
  icon,
  label,
  hint,
  onPress,
  disabled = false,
  size = SIDE_BUTTON_SIZE,
  testID,
}: {
  icon: IconName;
  label: string;
  hint?: string;
  onPress: () => void;
  disabled?: boolean;
  size?: number;
  testID?: string;
}): React.ReactElement {
  return (
    <Pressable
      testID={testID}
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.glass,
        {
          width: size,
          height: size,
          backgroundColor: pressed ? IMMERSIVE_GLASS.pressed : IMMERSIVE_GLASS.fill,
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <Icon name={icon} size={size === SIDE_BUTTON_SIZE ? 22 : 20} color={IMMERSIVE_GLASS.text} />
    </Pressable>
  );
}

/** A round glass button with its word hanging under it, as the cropper's Rotate. */
function CaptionedButton(props: {
  icon: IconName;
  label: string;
  hint?: string;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
}): React.ReactElement {
  return (
    <View style={styles.slot}>
      <GlassButton {...props} />
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={styles.caption}>
        <UiText
          variant="bodySmall"
          color={IMMERSIVE_GLASS.caption}
          numberOfLines={1}
          style={[styles.captionText, props.disabled ? { opacity: 0.6 } : null]}
        >
          {props.label}
        </UiText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  stageColour: {
    backgroundColor: CROPPER_STAGE,
  },
  topBar: {
    height: TOP_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: TOP_BAR_GAP,
    paddingHorizontal: SIDE_MARGIN,
  },
  topSlot: {
    width: TOP_BAR_HEIGHT,
    height: TOP_BAR_HEIGHT,
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
  },
  glass: {
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: IMMERSIVE_GLASS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchRow: {
    alignItems: 'center',
    marginTop: 12,
  },
  stage: {
    flex: 1,
    marginTop: 16,
    marginBottom: GUIDE_GAP_ABOVE_CONTROLS,
    overflow: 'hidden',
  },
  bottomBar: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'flex-start',
    paddingHorizontal: SIDE_MARGIN,
    // The captions hang below the round buttons; the row reserves their space.
    paddingBottom: CAPTION_GAP + CAPTION_LINE_HEIGHT,
  },
  slot: {
    width: SIDE_BUTTON_SIZE,
    height: SIDE_BUTTON_SIZE,
  },
  caption: {
    position: 'absolute',
    top: SIDE_BUTTON_SIZE + CAPTION_GAP,
    left: -SIDE_BUTTON_SIZE / 2,
    right: -SIDE_BUTTON_SIZE / 2,
    alignItems: 'center',
  },
  captionText: {
    fontSize: 12,
    lineHeight: CAPTION_LINE_HEIGHT,
    fontWeight: '500',
  },
  retake: {
    flexDirection: 'row',
    gap: 8,
    height: SIDE_BUTTON_SIZE,
    marginTop: 16,
    marginHorizontal: SIDE_MARGIN,
    paddingHorizontal: 20,
  },
  retakeText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
