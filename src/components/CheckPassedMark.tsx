import React, { useEffect } from 'react';
import { AccessibilityInfo, Platform, View } from 'react-native';

import { useText } from '../i18n/useText';
import { CapturedTickBadge, useCapturedTickPop } from './viewfinder/CapturedTick';

/**
 * The tick a passed check turns into (lib/check-passed-hold.ts): the very
 * badge the selfie shows the moment its photo is taken (viewfinder/
 * CapturedTick), a 72pt solid success circle with a white tick that pops in,
 * so a passed document and a taken selfie say "done" the same way (user,
 * 2026-12-11). Under reduced motion it fades in instead. "Done" is announced:
 * Android reads the live region, iOS has none, so it is said. The waiting
 * screen holds it in the loader's box, so the screen keeps still.
 */
export function CheckPassedMark(): React.ReactElement {
  const t = useText();
  const { shown, reduceMotion } = useCapturedTickPop();
  const done = t('common.done');

  useEffect(() => {
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(done);
  }, [done]);

  return (
    <View testID="check-passed" accessible accessibilityLabel={done} accessibilityLiveRegion="polite">
      <CapturedTickBadge shown={shown} reduceMotion={reduceMotion} />
    </View>
  );
}
