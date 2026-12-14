import React, { createContext, useCallback, useContext, useRef } from 'react';
import { ScrollView, View, type LayoutChangeEvent, type ScrollViewProps, type Text } from 'react-native';

// ---------------------------------------------------------------------------
// The pinned bar (all SDKs, user 2026-12-12): the iOS large-title sheet.
//
// FloatingSheet draws a slim bar with the handle and the close that never
// scrolls. Under it the sheet's body is one scroll view (SheetScrollView): the
// hero, the large title and its line scroll with the rest. Once the large
// title has gone under the bar, a compact copy of it fades and slides into the
// bar and a hairline shows under the bar; scrolling back up reverses it.
//
// The sheet's title tells the bar where it ends (useSheetTitle), in the scroll
// content's own coordinates, so the bar only has to compare that with how far
// the body has scrolled.
// ---------------------------------------------------------------------------

export { SHEET_BAR_FADE_MS, SHEET_BAR_SLIDE, sheetBarTargets, sheetTitleCollapsed } from './sheetBar';

/** A titled sheet's large title, drawn at the top of its scrolling body. */
export interface SheetLargeTitle {
  title: string;
  description?: string;
}

export interface SheetChrome {
  /** Fed by the body's scroll view. */
  onScroll: NonNullable<ScrollViewProps['onScroll']>;
  /** The large title's text and where its foot is in the scroll content. */
  setTitle: (title: string, bottom: number) => void;
  /** The scroll content, the title measures itself against it. */
  contentRef: React.RefObject<View | null>;
  /** The titled header FloatingSheet was given: SheetScrollView draws it first. */
  largeTitle: SheetLargeTitle | null;
  /** Draws a large title (FloatingSheet's own look), `inset` in from the sides. */
  renderLargeTitle: (title: SheetLargeTitle, inset: number) => React.ReactNode;
}

export const SheetChromeContext = createContext<SheetChrome | null>(null);

export function useSheetChrome(): SheetChrome | null {
  return useContext(SheetChromeContext);
}

/**
 * Spread on a sheet's large title (`<UiText {...useSheetTitle(title)}>`): it
 * tells the bar where the title ends, so the compact title shows once it has
 * scrolled away. Does nothing outside a sheet.
 */
export function useSheetTitle(title: string): { ref: React.RefObject<Text | null>; onLayout: (e: LayoutChangeEvent) => void } {
  const chrome = useSheetChrome();
  const ref = useRef<Text | null>(null);
  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      if (!chrome) return;
      const { y, height } = e.nativeEvent.layout;
      const node = ref.current as unknown as { measureLayout?: (rel: unknown, ok: (x: number, y: number, w: number, h: number) => void, fail?: () => void) => void } | null;
      const content = chrome.contentRef.current;
      if (node?.measureLayout && content) {
        node.measureLayout(
          content,
          (_x, top, _w, h) => chrome.setTitle(title, top + h),
          () => chrome.setTitle(title, y + height),
        );
        return;
      }
      chrome.setTitle(title, y + height);
    },
    [chrome, title],
  );
  return { ref, onLayout };
}

/**
 * The sheet's body: the one scroll view under the pinned bar. FloatingSheet
 * wraps its children in one; a sheet with a footer of its own (a Save at the
 * foot) passes `scroll={false}` and uses this for the part that scrolls. A
 * titled sheet's large title is drawn at its top, so it scrolls too.
 */
export function SheetScrollView({
  children,
  onScroll,
  titleInset = 0,
  ...props
}: ScrollViewProps & {
  children?: React.ReactNode;
  /** Side padding for the large title where the content does not pad itself. */
  titleInset?: number;
}): React.ReactElement {
  const chrome = useSheetChrome();
  return (
    <ScrollView
      bounces={false}
      keyboardShouldPersistTaps="handled"
      scrollEventThrottle={16}
      {...props}
      onScroll={(e) => {
        chrome?.onScroll(e);
        onScroll?.(e);
      }}
    >
      <View ref={chrome?.contentRef} collapsable={false}>
        {chrome?.largeTitle ? chrome.renderLargeTitle(chrome.largeTitle, titleInset) : null}
        {children}
      </View>
    </ScrollView>
  );
}
