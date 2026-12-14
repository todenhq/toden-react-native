import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { initialWindowMetrics } from 'react-native-safe-area-context';
import { sheetMaxHeight } from '../../lib/sheet-height';
import { sheetBorderColor, spacing } from '../../config/theme';
import { displayCornerRadius } from '../../lib/screen-corners';
import { useTheme } from '../runtime';
import { useReduceMotion } from '../StaggerIn';
import { GlassIconButton } from '../GlassIconButton';
import { UiText } from '../Typography';
import { FlowDirection } from '../../i18n/FlowLanguageRoot';
import { useText } from '../../i18n/useText';
import {
  SHEET_BAR_FADE_MS,
  SheetChromeContext,
  SheetScrollView,
  sheetBarTargets,
  sheetTitleCollapsed,
  useSheetTitle,
  type SheetChrome,
  type SheetLargeTitle,
} from './sheetChrome';

// ---------------------------------------------------------------------------
// FloatingSheet — the shell every bottom sheet in the SDK sits in.
//
// A floating card: detached from the screen's edges by a TIGHT gap (8px), all
// four corners rounded, a grab handle centred under a whisper of padding. The
// gap is deliberately small — the earlier float swam in margin and spent
// screen height a phone does not have, while welding it flush read as a
// different surface from the SDK's glass language. The 8px is what says
// "card above the page" without costing content room.
//
// It offers three ways out, because a sheet that can only be dismissed one way
// is a trap for whichever user does not find that way:
//   • swipe it down,
//   • the close button,
//   • tap the backdrop.
//
// Shared rather than copied into each sheet: swipe-to-dismiss is the kind of
// thing that rots when it exists in four places, and the sheets would drift
// apart on handle size, dismiss threshold and safe-area maths.
// ---------------------------------------------------------------------------

/** Detached from the screen edges by a tight, even gap. */
const FLOAT_GAP = spacing.sm;

/**
 * The float's corner radius is PRESENTATION GRAMMAR, not branding — and it is
 * computed the way Apple computes nested corners: CONCENTRIC with the display,
 * i.e. the device's own corner radius minus the gap, so the sheet's curve runs
 * parallel to the phone's. Square-cornered screens have no curve to be
 * concentric with, so they take the web SDK's default sheet radius (28). Never the
 * brand-scaled `radius` tokens: an org whose buttons are 4px square should not
 * get a squared-off bottom sheet.
 */
const screenRadius = displayCornerRadius();
const SHEET_RADIUS = screenRadius > 0 ? Math.max(screenRadius - FLOAT_GAP, 16) : 28;

/**
 * The corner curve eats into the header, so the close button's inset SCALES
 * with the radius — ~0.42·R is where the system sheet sits its own X. A fixed
 * inset that cleared 38pt corners sat ON the curve at a 16-class phone's 47.
 */
const CLOSE_INSET = Math.max(14, Math.round(SHEET_RADIUS * 0.42));

/** The close's distance from the panel's top, as the bar draws it. */
const CLOSE_TOP = Math.min(16, Math.max(6, CLOSE_INSET - 6));

/** How far down a drag must travel before release dismisses instead of springing back. */
const DISMISS_DISTANCE = 90;
/** A flick dismisses at any distance — velocity is intent, distance is only evidence of it. */
const DISMISS_VELOCITY = 0.7;

export interface FloatingSheetProps {
  visible: boolean;
  onClose: () => void;
  children?: React.ReactNode;
  /** Extra bottom offset, e.g. a raised keyboard. */
  bottomOffset?: number;
  /** Caps the panel; the body owns its own scrolling. */
  maxHeight?: number;
  /**
   * Hold the panel at its full height (the cap above, less any keyboard)
   * instead of shrinking to its content. For a searchable list: without it the
   * sheet shrinks as the results narrow and sinks behind the keyboard, and the
   * one result left is out of sight. The body then fills the space below the
   * header, so its list should `flex: 1`.
   */
  fill?: boolean;
  /** Accessible label for the close button. */
  closeLabel?: string;
  /**
   * The house sheet header (the web SDK's SheetHeader): the title, an optional
   * line under it, and the close button on the same row. Every titled sheet
   * passes it here, so the title and the close sit the same everywhere.
   */
  title?: string;
  description?: string;
  /** The header as it was before the 2026-12-02 redesign: the select keeps
   *  its own style (user). */
  classicHeader?: boolean;
  /**
   * Wrap the children in the sheet's one scroll view under the pinned bar
   * (SheetScrollView). On by default; a sheet whose list scrolls itself (a
   * classic header's FlatList) or that keeps a footer at its foot passes
   * false and uses SheetScrollView for the part that scrolls.
   */
  scroll?: boolean;
  /**
   * Fires once the modal has finished going away (iOS only, from `Modal`).
   *
   * Needed by callers that must wait for THIS sheet to be gone before opening
   * another one — iOS refuses to present a second modal while the first is
   * still on screen.
   */
  onDismiss?: () => void;
}

export function FloatingSheet({
  visible,
  onClose,
  children,
  bottomOffset = 0,
  maxHeight,
  fill = false,
  closeLabel: closeLabelProp,
  onDismiss,
  title,
  description,
  classicHeader = false,
  scroll = !classicHeader,
}: FloatingSheetProps): React.ReactElement {
  const { colors, mode } = useTheme();
  const t = useText();
  const closeLabel = closeLabelProp ?? t('common.close');
  // Reduced motion: the sheet fades in and out where it would slide, and the
  // close button, backdrop and Android's back close it at once.
  const reduceMotion = useReduceMotion();
  const reduceMotionRef = useRef(reduceMotion);
  reduceMotionRef.current = reduceMotion;

  // The pinned bar's compact title and hairline (sheetChrome.tsx): shown once
  // the large title has scrolled under the bar, hidden again on the way back.
  const [compactTitle, setCompactTitle] = useState(title && !classicHeader ? title : '');
  const [collapsed, setCollapsed] = useState(false);
  const collapsedRef = useRef(false);
  const titleBottomRef = useRef<number | null>(null);
  const scrollYRef = useRef(0);
  const contentRef = useRef<View | null>(null);
  const collapseAnim = useRef(new Animated.Value(0));
  const updateCollapsed = useCallback(() => {
    const next = sheetTitleCollapsed(scrollYRef.current, titleBottomRef.current);
    if (next === collapsedRef.current) return;
    collapsedRef.current = next;
    setCollapsed(next);
  }, []);
  useEffect(() => {
    const { opacity } = sheetBarTargets(collapsed);
    // Reduced motion: an instant swap.
    if (reduceMotion) {
      collapseAnim.current.setValue(opacity);
      return;
    }
    Animated.timing(collapseAnim.current, {
      toValue: opacity,
      duration: SHEET_BAR_FADE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [collapsed, reduceMotion]);
  // A reopened sheet starts at the top, expanded.
  useEffect(() => {
    if (!visible) return;
    scrollYRef.current = 0;
    collapsedRef.current = false;
    setCollapsed(false);
    collapseAnim.current.setValue(0);
  }, [visible]);
  const largeTitle: SheetLargeTitle | null = useMemo(
    () => (title && !classicHeader ? { title, description } : null),
    [title, description, classicHeader],
  );
  // Each opening slides on a value of its OWN.
  //
  // One value kept for the sheet's whole life left a reopened sheet stuck off
  // screen with only the backdrop showing (2026-11-21, the country picker,
  // closed and opened again at once). After the slide-away, the value sat at
  // its off-screen end, and when the Modal unmounted its content React Native
  // read that native value back into it a moment LATER. Reopening inside that
  // moment reset the value to 0 first, then the late read-back put it off
  // screen again. A new value per opening cannot be reached by the old one's
  // read-back. The drag and the dismissals read the current one through the ref.
  const translateRef = useRef(new Animated.Value(0));
  const wasVisible = useRef(false);
  if (visible && !wasVisible.current) translateRef.current = new Animated.Value(0);
  wasVisible.current = visible;
  const translateY = translateRef.current;
  // The DEVICE's status bar: this sheet is its own full-screen modal, so the
  // flow's insets do not apply. Without a cap a long form grew under it.
  const { height: screenHeight } = useWindowDimensions();
  const statusBar =
    initialWindowMetrics?.insets.top ?? (Platform.OS === 'android' ? StatusBar.currentHeight ?? 24 : 47);
  const cappedHeight = sheetMaxHeight(screenHeight, statusBar, FLOAT_GAP, bottomOffset, maxHeight);

  // The PanResponder is built once, so it would otherwise close over the FIRST
  // onClose forever and stop dismissing after the parent re-renders.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // A reopened sheet can be dismissed again.
  const closingRef = useRef(false);
  useEffect(() => {
    if (visible) closingRef.current = false;
  }, [visible]);

  // The close button, the backdrop and Android's back all slide the sheet
  // down first, as a drag does, rather than removing it at once: a parent
  // that unmounts the sheet on close would otherwise skip the Modal's own
  // slide.
  const dismiss = (): void => {
    if (closingRef.current) return;
    closingRef.current = true;
    if (reduceMotionRef.current) {
      onCloseRef.current();
      return;
    }
    Animated.timing(translateRef.current, {
      toValue: 700,
      duration: 200,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(() => onCloseRef.current());
  };

  const pan = useRef(
    PanResponder.create({
      // Claim on touch START, not just on move.
      //
      // The panel is wrapped in a Pressable to swallow backdrop taps, and a
      // Pressable takes the responder the instant a finger lands. Asking only
      // on move meant that Pressable had already won and the drag never began.
      // `onStartShouldSetResponder` bubbles from the deepest view up, and this
      // header is deeper than that wrapper, so claiming here beats it — while
      // the close button, deeper still, keeps winning its own taps.
      onStartShouldSetPanResponder: () => true,
      // Kept for the case where a touch begins as something else and turns
      // into a drag. Downward only: stealing horizontal or upward gestures
      // would make the scrollable bodies below feel broken.
      onMoveShouldSetPanResponder: (_, g) => g.dy > 4 && Math.abs(g.dy) > Math.abs(g.dx),
      // Once the drag owns the gesture, nothing may take it mid-pull.
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        // Downward only: dragging up must not detach the sheet from its corner.
        if (g.dy > 0) translateRef.current.setValue(g.dy);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > DISMISS_DISTANCE || g.vy > DISMISS_VELOCITY) {
          Animated.timing(translateRef.current, {
            toValue: 700,
            duration: 180,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }).start(() => onCloseRef.current());
          return;
        }
        Animated.spring(translateRef.current, {
          toValue: 0,
          useNativeDriver: true,
          bounciness: 0,
        }).start();
      },
    }),
  ).current;

  // A TIGHT float: detached from the edges by a whisper (8px), not welded to
  // them and not swimming in margin. The gap is what says "card above the
  // page" — any more of it and the sheet loses height it needs for content.
  const panel: ViewStyle = {
    marginHorizontal: FLOAT_GAP,
    // The CARD sits low, like the system share sheet: a tight 8px off the
    // screen edge, with the home indicator riding ON the card. Reserving the
    // whole safe-area under it left the sheet hovering mid-air. The CONTENT
    // still clears the indicator — that inset moves INSIDE the card (below).
    marginBottom: bottomOffset > 0 ? bottomOffset + FLOAT_GAP : FLOAT_GAP,
  };

  const chrome: SheetChrome = useMemo(
    () => ({
      onScroll: (e) => {
        scrollYRef.current = e.nativeEvent.contentOffset.y;
        updateCollapsed();
      },
      setTitle: (text, bottom) => {
        titleBottomRef.current = bottom;
        setCompactTitle(text);
        updateCollapsed();
      },
      contentRef,
      largeTitle,
      renderLargeTitle: (large, inset) => <LargeTitle title={large} inset={inset} />,
    }),
    [largeTitle, updateCollapsed],
  );
  const barMotion = sheetBarTargets(true);

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'fade' : 'slide'}
      onRequestClose={dismiss}
      onDismiss={onDismiss}
    >
      {/* Its own native window, so its own layout root: laid out in the
          flow's writing direction (i18n/FlowLanguageRoot.tsx). */}
      <FlowDirection style={{ justifyContent: 'flex-end' }}>
        {/* The backdrop is a SIBLING behind the panel, not its parent. Wrapped
            in Pressables (one to dismiss, one to swallow taps on the panel),
            a scrolling body never got the gesture on Android: the touchable
            took the responder and a long list could not be scrolled. */}
        <Pressable
          onPress={dismiss}
          accessibilityLabel={t('general.dismiss')}
          style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.5)' }]}
        />
        <Animated.View style={[panel, { transform: [{ translateY }] }]}>
          {/* A solid panel, the flow's own background: sheets are full of text
              and codes that have to read clearly, so nothing shows through.
              Liquid Glass stays on the chrome that floats over content. The
              brand-tinted edge is what lifts it off the page now that the
              material no longer does. */}
          <View
            style={{
              backgroundColor: colors.background,
              borderWidth: 1,
              borderColor: sheetBorderColor(colors.primary, mode),
              // Floating card: all four corners round, not just the top
              // pair — at the SYSTEM sheet's radius, never the brand scale.
              borderRadius: SHEET_RADIUS,
              ...(fill ? { height: cappedHeight } : { maxHeight: cappedHeight }),
              // No bottom padding, deliberately: a scrolling body runs all
              // the way to the lip and is CLIPPED by the curve — content
              // sliding under the rounded edge, the way the system does it.
              overflow: 'hidden',
            }}
          >
            {/* The pinned bar (user, 2026-12-12): the handle and the close,
                never scrolled. The drag lives on the bar, NOT the whole panel:
                bodies here scroll, and a panel-wide responder fights the list
                for every downward swipe. */}
            {title && classicHeader ? (
              // The header as it was, for the select (user, 2026-12-02): its
              // small title stays in the bar beside the close.
              <View {...pan.panHandlers} style={{ paddingStart: spacing.md + 4, paddingEnd: CLOSE_INSET, paddingBottom: spacing.sm }}>
                <View style={{ alignSelf: 'center', width: 36, height: 5, borderRadius: 2.5, marginTop: 8, backgroundColor: colors.border }} />
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 6 }}>
                  <View style={{ flex: 1, minWidth: 0, paddingTop: 4 }}>
                    <UiText variant="heading3" accessibilityRole="header" style={{ lineHeight: 24 }}>
                      {title}
                    </UiText>
                    {description ? (
                      <UiText variant="bodySmall" color={colors.textSecondary} style={{ marginTop: 2 }}>
                        {description}
                      </UiText>
                    ) : null}
                  </View>
                  <GlassIconButton icon="close" onPress={dismiss} size={32} iconSize={18} accessibilityLabel={closeLabel} />
                </View>
              </View>
            ) : (
              <View
                {...pan.panHandlers}
                testID="sheet-bar"
                style={{
                  flexDirection: 'row',
                  // TOP, not centre. Centred, the handle sits against the
                  // tallest child, so the close button's height decided how far
                  // down the panel the grabber sat. Each now hangs off the top
                  // with its own offset, which is what puts the handle at the
                  // lip where a grabber belongs. Matches the Flutter sheet.
                  alignItems: 'flex-start',
                  // Radius-proportional (CLOSE_INSET): deep concentric corners
                  // need the button further from the edges than shallow ones.
                  paddingHorizontal: CLOSE_INSET,
                  paddingBottom: spacing.sm,
                }}
              >
                <View style={{ flex: 1 }} />
                {/* Grab handle — says "draggable" without a caption. */}
                <View
                  style={{
                    width: 36,
                    height: 5,
                    borderRadius: 2.5,
                    marginTop: 8,
                    backgroundColor: colors.border,
                  }}
                />
                {/* Pushed down as well as in: the button's own box already
                    holds the icon off its edges, so set flush to the top it
                    hung off the corner instead of tucking into it. */}
                <View
                  style={{
                    flex: 1,
                    alignItems: 'flex-end',
                    marginTop: CLOSE_TOP,
                  }}
                >
                  <GlassIconButton
                    icon="close"
                    onPress={dismiss}
                    size={32}
                    iconSize={18}
                    accessibilityLabel={closeLabel}
                  />
                </View>
                {/* The compact title: the large title's name once it has
                    scrolled under the bar. Hidden from screen readers, so the
                    title is not read twice; the large title stays the header. */}
                <Animated.View
                  pointerEvents="none"
                  accessible={false}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  testID="sheet-compact-title"
                  style={{
                    position: 'absolute',
                    top: CLOSE_TOP,
                    height: 32,
                    start: CLOSE_INSET + 40,
                    end: CLOSE_INSET + 40,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: collapseAnim.current,
                    transform: [
                      {
                        translateY: collapseAnim.current.interpolate({
                          inputRange: [0, 1],
                          outputRange: [sheetBarTargets(false).translateY, barMotion.translateY],
                        }),
                      },
                    ],
                  }}
                >
                  <UiText variant="bodyMedium" numberOfLines={1} color={colors.textDark} style={{ fontWeight: '600' }}>
                    {compactTitle}
                  </UiText>
                </Animated.View>
                {/* The hairline under the bar, only while collapsed. */}
                <Animated.View
                  pointerEvents="none"
                  testID="sheet-hairline"
                  style={{
                    position: 'absolute',
                    start: 0,
                    end: 0,
                    bottom: 0,
                    height: StyleSheet.hairlineWidth,
                    backgroundColor: colors.border,
                    opacity: collapseAnim.current,
                  }}
                />
              </View>
            )}
            <SheetChromeContext.Provider value={chrome}>
              {scroll ? (
                // The sheet's one scroll view, under the bar: the hero, the
                // large title and its line scroll with the body.
                <SheetScrollView style={{ flexGrow: 0, flexShrink: 1 }} titleInset={spacing.lg}>
                  {children}
                </SheetScrollView>
              ) : fill ? (
                <View style={{ flex: 1, minHeight: 0 }}>{children}</View>
              ) : (
                children
              )}
            </SheetChromeContext.Provider>
          </View>
        </Animated.View>
      </FlowDirection>
    </Modal>
  );
}

/**
 * A titled sheet's large title, at the top of its scrolling body (user,
 * 2026-12-12): the larger heading and its line in the softer text (the chip
 * intro's title, 2026-12-02). It tells the bar where it ends, so its compact
 * copy shows in the bar once it has scrolled away.
 */
function LargeTitle({ title, inset }: { title: SheetLargeTitle; inset: number }): React.ReactElement {
  const { colors } = useTheme();
  const measure = useSheetTitle(title.title);
  return (
    <View style={{ paddingHorizontal: inset, paddingTop: 2, paddingBottom: spacing.md }}>
      <UiText variant="heading2" accessibilityRole="header" {...measure}>
        {title.title}
      </UiText>
      {title.description ? (
        <UiText variant="bodyMedium" color={colors.textSecondary} style={{ marginTop: spacing.xs }}>
          {title.description}
        </UiText>
      ) : null}
    </View>
  );
}
