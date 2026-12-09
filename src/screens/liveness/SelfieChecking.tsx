import React from 'react';
import { View } from 'react-native';

import { OwnTheme, useTheme } from '../../components/theme-provider';
import { SubmittedWaiting } from '../SubmittedWaiting';
import { StyleAbsFill } from './constants';
import { useText } from '../../i18n/useText';

/**
 * What the liveness step shows while the selfie just taken is uploaded and
 * checked (can the face comparison read it?), with the review switched off:
 * the same waiting screen the document step shows while its photo is checked
 * (document/DocumentHandover). It used to show the hand-over's own words, which
 * describe the submission, while the check was still running (2026-11-30). A
 * selfie the check cannot read brings the review back with what to do.
 * Mirrors Flutter's SelfieChecking.
 */
export function SelfieChecking({
  retryInfo,
}: {
  retryInfo: { attempt: number; total: number } | null;
}): React.ReactElement {
  // In the person's own theme, as the review is: the camera is done, so there
  // is no face left to light, and a dark flow stays dark (user, 2026-12-02).
  return (
    <OwnTheme>
      <OwnBackground>
        <Waiting retryInfo={retryInfo} />
      </OwnBackground>
    </OwnTheme>
  );
}

/** The screen behind the words, in the theme around it, over the lit step. */
function OwnBackground({ children }: { children: React.ReactNode }): React.ReactElement {
  const { colors } = useTheme();
  return <View style={[StyleAbsFill, { backgroundColor: colors.background }]}>{children}</View>;
}

function Waiting({ retryInfo }: { retryInfo: { attempt: number; total: number } | null }): React.ReactElement {
  const t = useText();
  return (
    <SubmittedWaiting
      title={t('presence.check.handoverTitle')}
      description={
        retryInfo
          ? t('presence.review.retrying', { attempt: retryInfo.attempt, total: retryInfo.total })
          : t('presence.check.handoverDescription')
      }
    />
  );
}
