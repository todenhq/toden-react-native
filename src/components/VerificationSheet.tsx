import React, { useState } from "react";
import { Platform, ScrollView, StatusBar, View } from "react-native";
import { StatusBarController } from "./StatusBarController";
import { initialWindowMetrics } from "react-native-safe-area-context";

import { headerSurface, spacing } from "../config/theme";
import { useKeyboardInset } from "../lib/use-keyboard-inset";
import type { SupportedCountry } from "../types/config";
import { useVerificationConfig, useTheme } from "./runtime";
import { useBranding } from "./useBranding";
import { BrandBar } from "./BrandBar";
import { PoweredBy } from "./PoweredBy";
import { StepHeader } from "./StepHeader";
import { StepIndicator } from "./StepIndicator";
import { ProgressBar } from "./ProgressBar";
import { GlassIconButton } from "./GlassIconButton";
import { LanguageHeaderButton } from "./LanguagePicker";
import { TestResultControl, useTestResultControlShown } from "./TestResultControl";

/** Padding above and below the brand row when it is the header's only row. */
const SOLE_ROW_PADDING = 19;
import { GlassSurface, supportsLiquidGlass } from "./glass/GlassSurface";
import { SandboxBanner, useSandboxBannerVisible } from "./SandboxBanner";
import { GlassGroup } from "./glass/GlassGroup";
import { FlashOverlay } from "./FlashOverlay";
import { ImmersiveSheetControls } from "./ImmersiveSheetControls";
import { BrightScreen } from "./BrightScreen";
import { ScrollLockContext } from "./ScrollLock";
import { StepFooterContext, StepFooterOutlet } from "./StepFooter";
import { createStepFooterStore } from "../lib/stepFooter";
import { useText } from "../i18n/useText";

// Full-screen sheet shell — 1:1 with the Flutter SDK's VerificationBottomSheet:
//   • a tinted header block (Liquid Glass on iOS 26) with a bottom border:
//       row 1 → brand bar (left) + theme toggle + close (glass icon buttons)
//       row 2 → StepHeader (back + title + country flag, description)
//       row 3 → segmented step indicator
//   • scrollable step body below.

export interface VerificationSheetProps {
  children: React.ReactNode;
  title: string;
  description?: string | null;
  /** 0–1 progress fraction; null hides the step indicator. */
  progress?: number | null;
  stepCount?: number | null;
  country?: SupportedCountry | null;
  onBack?: (() => void) | null;
  onClose: () => void;
  /** Hide the persistent brand bar (e.g. on a fatal config-error screen). */
  hideBrand?: boolean;
  /**
   * Render the step body as a fixed-height flex container instead of a scroll
   * view, so the step owns its own scrolling.
   *
   * Needed by any step with a PINNED element above a long list — the country
   * picker's search box, for one. RN gives a nested same-axis ScrollView an
   * unbounded height, so the inner list grows to fit every row, the outer
   * content outgrows the viewport, and the outer view scrolls the "pinned"
   * element off the top. `flexGrow: 1` cannot prevent that: it sets a minimum
   * height, not a maximum. Flutter hits the same wall and solves it the same
   * way (`VerificationBottomSheet.fillsViewport`).
   */
  fillsViewport?: boolean;
  /**
   * Hand the whole surface to the step — no header, no footer, no padding.
   *
   * Used by the live camera, which wants the entire display. It is a PROP
   * rather than the caller rendering its own tree because the toggle happens
   * MID-STEP: swapping the step's parent would unmount and remount it, losing
   * its state (the acknowledged primer, the captured sides) and restarting the
   * camera. Keeping one stable tree is the whole point.
   */
  immersive?: boolean;
  /**
   * With `immersive`: the step keeps the flow's own colours (the liveness
   * camera, whose surround is tinted with them) rather than a black camera
   * surface, and the sheet draws back and close over it, since there is no
   * header left to hold them.
   */
  immersiveControls?: boolean;
}

export function VerificationSheet({
  children,
  title,
  description,
  progress,
  stepCount,
  country,
  onBack,
  onClose,
  hideBrand,
  fillsViewport,
  immersive = false,
  immersiveControls = false,
}: VerificationSheetProps): React.ReactElement {
  const { colors, mode, toggle, forced: themeForced } = useTheme();
  const t = useText();
  const config = useVerificationConfig();
  const { logoUri, companyName } = useBranding();
  // Android-only (0 on iOS): the translucent Modal blocks adjustResize there,
  // so the keyboard height is added to the scroll padding by hand.
  const keyboardInset = useKeyboardInset();

  const [bannerHeight, setBannerHeight] = useState(0);
  // A control being dragged (the signature pad) holds the scroll still.
  const [scrollLocked, setScrollLocked] = useState(false);
  // What the step pins above PoweredBy (components/StepFooter.tsx).
  const [footer] = useState(createStepFooterStore);
  const tint = headerSurface(colors, mode);
  // Decides who absorbs the status-bar inset: the banner sits above the header,
  // so when it renders it is the topmost element and takes it instead.
  const bannerVisible = useSandboxBannerVisible();
  const hasProgress = progress != null && stepCount != null;
  // The three styles are mutually exclusive: the bar REPLACES the step row
  // rather than joining it (two progress indicators on one header would be
  // noise, and the point of the bar is that it costs no height), and 'none'
  // drops both. Switching on the resolved style rather than negating flags
  // keeps a future fourth style from silently falling into the 'steps' branch.
  const progressStyle = config.progressStyle ?? "bar";
  const showIndicator = hasProgress && progressStyle === "steps";
  const showBar = hasProgress && progressStyle === "bar";

  // The header's bottom padding is the GAP to whatever sits under the brand
  // row — the title block or the step row. With neither (a step that owns its
  // own title, and progress off or drawn as the edge bar), that padding is
  // space to a row that never renders, and the brand + controls read as
  // sitting high in the band rather than centred on one line. Fall back to the
  // row's own top padding so the two edges match.
  //
  // The bar is exempt: it is absolutely positioned ON the bottom edge, so the
  // wider padding is what keeps it clear of the controls.
  const hasRowBelowBrand = !!(title || onBack) || showIndicator;
  // With no row below (consent, submitted), the brand row is the header's only
  // content: it sits centred with the Flutter sheet's height there (20pt above
  // and below its 38pt controls, so 19 around our 40pt glass row).
  const headerPaddingBottom = hasRowBelowBrand ? spacing.md : SOLE_ROW_PADDING;
  const headerPaddingTop = hasRowBelowBrand ? spacing.sm : SOLE_ROW_PADDING;
  const showBrand = !hideBrand && !!logoUri;
  // The tester's Test result control, in Sandbox and Development while the
  // picker is offered (components/TestResultControl.tsx).
  const testerControl = useTestResultControlShown();

  // On iOS the modal is a pageSheet by default (sits below the status bar), but
  // `disableClose` presents it full-screen (to drop the swipe-to-dismiss), so it
  // then extends under the notch + over the home indicator and needs its own
  // safe-area insets — the pageSheet provides them for free.
  const iosFullScreen = Platform.OS === "ios" && config.disableClose === true;

  // Static safe-area snapshot (captured at app launch — no SafeAreaProvider
  // needed). On Android 15+/API 35+ the modal is drawn EDGE-TO-EDGE, and
  // `StatusBar.currentHeight` is unreliable there, so the real top inset comes
  // from here.
  const sa = initialWindowMetrics?.insets;

  // Keep the header controls clear of the status bar / notch.
  //   • Android: full-screen edge-to-edge modal → clear the status bar using the
  //     safe-area top inset (fall back to StatusBar.currentHeight, then 28dp).
  //   • iOS pageSheet: already below the status bar → no inset.
  //   • iOS full-screen (disableClose): 56 covers the status bar + notch.
  const topInset =
    Platform.OS === "android"
      ? sa?.top || StatusBar.currentHeight || 28
      : iosFullScreen
        ? 56
        : 0;

  // Clear the home indicator / nav bar at the bottom of a full-screen modal.
  const bottomInset =
    Platform.OS === "android" ? (sa?.bottom ?? 0) : iosFullScreen ? 34 : 0;

  return (
    <View
      style={{
        flex: 1,
        backgroundColor:
          immersive && !immersiveControls ? "#000000" : colors.background,
      }}
    >
      {/* The SDK theme drives the status-bar glyph colour so it stays readable on
          the modal background — light glyphs in dark mode, dark in light mode.
          Android: JS StatusBar/SystemBars can't reach the <Modal>'s Dialog window,
          so a native view (StatusBarController) themes it from inside the modal.
          iOS: only the full-screen modal (disableClose) slides under the bar — the
          default pageSheet keeps the host bar above the card. */}
      {/* A full-screen camera is black round its window now, the liveness one
          included (2026-12-02), so it takes light glyphs whatever the theme. */}
      {Platform.OS === "android" ? (
        <StatusBarController barStyle={immersive || mode === "dark" ? "light" : "dark"} />
      ) : iosFullScreen ? (
        <StatusBar
          barStyle={immersive || mode === "dark" ? "light-content" : "dark-content"}
          animated
        />
      ) : null}
      <View style={{ flex: 1 }}>
        {/* Above the header block (and outside the immersive branch) so a
            capture step that hides the chrome still says it is not live. It is
            then the topmost element, so it — not the header — absorbs the
            status-bar inset. */}
        <View onLayout={(e) => setBannerHeight(e.nativeEvent.layout.height)}>
          <SandboxBanner topInset={topInset} />
        </View>
        {/* Header block (glass on iOS 26, tinted surface otherwise) — dropped
            entirely when the step owns the display. */}
        {immersive ? null : (
          <GlassSurface
            glassStyle="regular"
            fallbackColor={tint}
            style={{
              // The bar sits ON this edge and paints its own track, so the
              // border would double it.
              borderBottomWidth: showBar ? 0 : 1,
              borderBottomColor: colors.border,
              paddingBottom: headerPaddingBottom,
            }}
          >
            {/* Row 1 — brand + controls */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingHorizontal: spacing.md,
                // The banner, when shown, already cleared the status bar above
                // us — padding for it again would leave a gap the width of the
                // notch between the strip and the brand row.
                paddingTop: (bannerVisible ? 0 : topInset) + headerPaddingTop,
              }}
            >
              <View
                style={{ flex: 1, flexDirection: "row", alignItems: "center" }}
              >
                {showBrand ? (
                  <BrandBar logoUri={logoUri!} companyName={companyName} />
                ) : null}
              </View>

              {/* Header controls: the language (when the flow offers a choice),
                the theme toggle and close. Two or more share a single Liquid
                Glass capsule (each button `plain`); one alone stands on its
                own glass instead of a one-icon capsule. None → nothing. */}
              {(() => {
                const showLanguage = config.languageSelector === true;
                const showToggle = config.showThemeToggle !== false;
                const showClose = !config.disableClose;
                const showTester = testerControl;
                // Two or more share one glass capsule (each button `plain`);
                // one alone keeps its own glass. Without Liquid Glass (Android,
                // iOS before 26) even one sits in the soft capsule, as on
                // Flutter and the web. Neither → nothing.
                const shown = [showTester, showLanguage, showToggle, showClose].filter(Boolean).length;
                const grouped = shown > 1 || (shown === 1 && !supportsLiquidGlass());
                const testerBtn = showTester ? <TestResultControl plain={grouped} /> : null;
                const languageBtn = showLanguage ? <LanguageHeaderButton plain={grouped} /> : null;
                const toggleBtn = showToggle ? (
                  <GlassIconButton
                    icon={mode === "dark" ? "sun" : "moon"}
                    onPress={toggle}
                    // Held light while the liveness camera lights the face
                    // (BrightScreen): shown disabled rather than hidden, so
                    // the close button does not jump.
                    disabled={themeForced}
                    plain={grouped}
                    accessibilityLabel={t("general.header.toggleTheme")}
                  />
                ) : null;
                const closeBtn = showClose ? (
                  <GlassIconButton
                    icon="close"
                    onPress={onClose}
                    plain={grouped}
                    accessibilityLabel={t("common.close")}
                  />
                ) : null;

                if (grouped) {
                  return (
                    <GlassGroup style={{ gap: 2 }}>
                      {testerBtn}
                      {languageBtn}
                      {toggleBtn}
                      {closeBtn}
                    </GlassGroup>
                  );
                }
                return testerBtn ?? languageBtn ?? toggleBtn ?? closeBtn;
              })()}
            </View>

            {/* Row 2 — title + back + flag */}
            {title || onBack ? (
              <View
                style={{
                  paddingHorizontal: spacing.md,
                  paddingTop: spacing.sm,
                }}
              >
                <StepHeader
                  title={title}
                  description={description}
                  onBack={onBack}
                  country={country}
                />
              </View>
            ) : null}

            {/* Row 3 — step indicator */}
            {showIndicator ? (
              <View style={{ marginTop: spacing.md }}>
                <StepIndicator progress={progress!} stepCount={stepCount!} />
              </View>
            ) : null}

            {/* Absolutely positioned, so it overlays the header's bottom edge
                instead of adding a row — the whole reason to prefer it. */}
            {showBar ? (
              <ProgressBar progress={progress!} stepCount={stepCount!} />
            ) : null}
          </GlassSurface>
        )}

        {/* Step body */}
        {fillsViewport ? (
          // Only the visual gap here, NOT the scroll variant's `xl`: that
          // padding exists so scrolled content clears the home indicator, but
          // in a fixed-height body it just lifts the list off the footer and
          // reads as a dead band. PoweredBy owns the safe-area inset already.
          <View
            style={{ flex: 1, padding: spacing.md, paddingBottom: spacing.md }}
          >
            <StepFooterContext.Provider value={footer}>{children}</StepFooterContext.Provider>
          </View>
        ) : (
          // IMMERSIVE keeps this a ScrollView rather than swapping in a View.
          // The toggle happens MID-STEP, and changing the children's parent
          // element remounts the step — which wiped the acknowledged primer and
          // bounced the user straight back to it. Same element, different
          // props: scrolling off and the padding dropped.
          <ScrollView
            scrollEnabled={!immersive && !scrollLocked}
            contentContainerStyle={
              immersive
                ? { flexGrow: 1 }
                : {
                    padding: spacing.md,
                    paddingTop: spacing.md,
                    paddingBottom: spacing.xl + keyboardInset,
                    flexGrow: 1,
                  }
            }
            keyboardShouldPersistTaps="handled"
            // No scroll bar: the keyboard's inset below makes every step
            // scrollable while it is up, and the bar then showed on a step
            // with nothing more to see (user, 2026-12-12). Flutter's steps
            // show none either; the step still scrolls when it needs to.
            showsVerticalScrollIndicator={false}
            // iOS: inset the content by the keyboard AND scroll the focused
            // input into view — the platform's own handling, which a
            // KeyboardAvoidingView only approximates. Without this the
            // keyboard simply covered the bottom of every input step.
            automaticallyAdjustKeyboardInsets={
              Platform.OS === "ios" && !immersive
            }
          >
            <ScrollLockContext.Provider value={setScrollLocked}>
              <StepFooterContext.Provider value={footer}>{children}</StepFooterContext.Provider>
            </ScrollLockContext.Provider>
          </ScrollView>
        )}

        {/* Vendor attribution — a sibling of the ScrollView, so it stays pinned
            while a long step scrolls under it. It now owns the bottom safe-area
            inset that the scroll padding used to carry. */}
        {/* What the step pins (StepFooter): "Use a sample document", the
            ready primer's button. A sibling of the body like PoweredBy, so it
            never scrolls away and never lies over the step's content. */}
        {immersive ? null : <StepFooterOutlet store={footer} />}
        {immersive ? null : <PoweredBy bottomInset={bottomInset} />}

        {/* Back and close for a step that has the whole sheet. After the
            body, so they sit over it; under the banner, which is in flow
            above. A sibling of the body, never its parent: wrapping the body
            would remount the step (see the note on the ScrollView). */}
        {immersive && immersiveControls ? (
          <ImmersiveSheetControls
            top={bannerHeight + (bannerVisible ? 0 : topInset) + 8}
            onBack={onBack ?? undefined}
            onClose={config.disableClose ? undefined : onClose}
          />
        ) : null}
      </View>

      {/* The flash paints over the WHOLE sheet — header, body and footer — but
          from inside the sheet's own tree, so its cutout and the camera preview
          scale together. It subscribes to the store itself, so a colour change
          re-renders this leaf and not the step (and not the camera).

          LAST sibling, on purpose. As the first child it sat below everything
          later in the tree, and on Android the header's elevated surface
          painted over it — the flash lit the body and stopped dead at the
          header. Last-with-elevation out-stacks the header on both platforms
          by construction. */}
      {/* The light theme and full brightness while the liveness camera is
          on. Before FlashOverlay, so the flash stays on top of its fade. */}
      <BrightScreen />
      <FlashOverlay />
    </View>
  );
}
