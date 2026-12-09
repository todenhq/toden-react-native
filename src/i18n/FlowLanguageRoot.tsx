import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { RequestedLanguageContext, useFlowLanguage } from './useFlowLanguage';

// ---------------------------------------------------------------------------
// The flow's writing direction. A right-to-left language (Arabic, Hebrew,
// Persian) lays the flow out from the right: Yoga mirrors every row and swaps
// start and end below a view whose `direction` is 'rtl'. Set on the flow's
// own roots only, never through I18nManager, which is the host app's setting.
// Mirrors the web SDK's i18n/FlowLanguageRoot.tsx.
// ---------------------------------------------------------------------------

/** `direction` for the flow's language: 'rtl' or 'ltr'. */
export function useFlowDirection(): 'rtl' | 'ltr' {
  return useFlowLanguage().rtl ? 'rtl' : 'ltr';
}

/**
 * A full-size view laid out in the flow's direction. Every native window the
 * flow opens (the flow's modal, a full-screen camera, a cropper, a sheet in
 * its own modal) starts a new layout root, so each wraps its content in one.
 */
export function FlowDirection({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}): React.ReactElement {
  const direction = useFlowDirection();
  return <View style={[{ flex: 1, direction }, style]}>{children}</View>;
}

/**
 * The root of the flow's modal: makes the props' `language` known to what
 * renders before the workflow resolves (the gate's loading and error screens),
 * and lays everything below out in that language's direction.
 */
export function FlowLanguageRoot({
  language,
  children,
}: {
  language?: string | null;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <RequestedLanguageContext.Provider value={language}>
      <FlowDirection>{children}</FlowDirection>
    </RequestedLanguageContext.Provider>
  );
}
