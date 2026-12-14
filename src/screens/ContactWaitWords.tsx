import React from 'react';
import { Text, View } from 'react-native';

import { UiAlert } from '../components/UiAlert';

// ---------------------------------------------------------------------------
// A send limit's countdown (screens/useSendWait.ts) is seen ticking but heard
// once: the ticking words are hidden from screen readers, and the words as
// first shown sit beside them, clipped to a point, where the live region and
// the iOS announcement read them. A screen reader would otherwise read the
// changing words every second, as the resend control's ticking time would
// (screens/ContactResendControl.tsx). Mirrors the web SDK's sr-only copy.
// ---------------------------------------------------------------------------

const CLIPPED = { position: 'absolute', width: 1, height: 1, overflow: 'hidden' } as const;

export function ContactWaitWords({ heard, children }: { heard: string; children: React.ReactNode }): React.ReactElement {
  return (
    <View>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {children}
      </View>
      <Text style={CLIPPED}>{heard}</Text>
    </View>
  );
}

/** The step's error card: a send limit's ticking words in place of `title`, which is what is heard. */
export function ContactErrorAlert({ title, live }: { title: string; live?: string | null }): React.ReactElement {
  return live ? (
    <ContactWaitWords heard={title}>
      <UiAlert variant="error" title={live} />
    </ContactWaitWords>
  ) : (
    <UiAlert variant="error" title={title} />
  );
}
