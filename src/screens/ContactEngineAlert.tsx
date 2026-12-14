import React from 'react';
import { View } from 'react-native';

import { spacing } from '../config/theme';
import { useFilledAfterSettle, useIosAnnouncement } from './contactAnnounce';
import { UiAlert } from '../components/UiAlert';
import { ContactErrorAlert } from './ContactWaitWords';

// ---------------------------------------------------------------------------
// The code panel's one alert in engine mode (phone code engine, 4.9.0).
//
// The assertive live region stays mounted for as long as the panel is, empty
// for the 150 ms settle (M5R2-09), and the alert renders inside it, so
// TalkBack hears each error as a change
// rather than skipping a region inserted with its text (review A2). On iOS,
// where live regions do nothing, the words are announced once per new error
// (review A1). The card itself is the legacy path's: a tinted error card,
// the words in its title. Legacy mode keeps 4.5.0's JSX in ContactCodeStep.
// ---------------------------------------------------------------------------

export function ContactEngineAlert({ title, live = null }: { title: string | null; live?: string | null }): React.ReactElement {
  const filled = useFilledAfterSettle();
  useIosAnnouncement(title, title);
  return (
    <View accessibilityLiveRegion="assertive">
      {filled && title ? (
        <View style={{ marginTop: spacing.md }}>
          {/* A send limit's wait counts down in the card, and is heard once (screens/ContactWaitWords.tsx). */}
          {live ? <ContactErrorAlert title={title} live={live} /> : <UiAlert variant="error" title={title} />}
        </View>
      ) : null}
    </View>
  );
}
