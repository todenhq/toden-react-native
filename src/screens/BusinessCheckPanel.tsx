import React from 'react';
import { View } from 'react-native';

import { radius, spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { UiAlert } from '../components/UiAlert';
import { useText } from '../i18n/useText';
import type { BusinessCheckState } from '../store/state';

// ---------------------------------------------------------------------------
// What the register said, when it was NOT a plain yes.
//
// The check is a paid, deliberate step, so it is shown rather than run
// invisibly: the applicant sees a company that is not on the register caught
// HERE instead of after documents and a selfie. Nothing is shown for a company
// that WAS found — the register's answer is already in the form the applicant
// is looking at, editable, and its officers are the next step. Mirrors the web
// SDK's BusinessCheckPanel.
// ---------------------------------------------------------------------------

export function BusinessCheckPanel({
  check,
}: {
  check: BusinessCheckState;
}): React.ReactElement | null {
  const t = useText();
  // `skipped` shows nothing on purpose. The organisation could not be charged,
  // which is not the applicant's problem and not something they can act on;
  // the check simply happens at submission instead. `checking` shows nothing
  // either — the loader lives inside the Continue button they just pressed.
  // Nor does `manual`: the applicant chose to type the company in, and no
  // register has been asked to say anything about it.
  if (
    check.status === 'idle' ||
    check.status === 'manual' ||
    check.status === 'skipped' ||
    check.status === 'found' ||
    check.status === 'checking'
  ) {
    return null;
  }

  if (check.status === 'not_found') {
    return (
      <UiAlert
        variant="warning"
        title={t('business.check.notFoundTitle')}
        message={t('business.check.notFoundBody')}
      />
    );
  }

  if (check.status === 'register_gap') {
    // The calm note, not the warning: the applicant can go on, typing the
    // company's details in by hand below (config/businessRegisterGap.ts).
    return (
      <NeutralPanel
        title={t('business.check.registerGapTitle')}
        body={t('business.check.registerGapBody')}
      />
    );
  }

  if (check.status === 'limit_reached') {
    // Not a failure: the submission still runs its own check. What it says is
    // "stop re-picking and look at the number", which is the only thing left
    // that helps.
    return (
      <NeutralPanel
        title={t('business.check.limitTitle')}
        body={t('business.check.limitBody')}
      />
    );
  }

  // unavailable — deliberately not "we could not find it": an outage is not
  // evidence that a business is unregistered.
  return (
    <NeutralPanel
      title={t('business.check.unavailableTitle')}
      body={t('business.check.unavailableBody')}
    />
  );
}

function NeutralPanel({ title, body }: { title: string; body: string }): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radius.sm,
        backgroundColor: colors.backgroundSecondary,
        padding: spacing.md,
      }}
    >
      <UiText variant="label">{title}</UiText>
      <UiText variant="bodySmall" color={colors.textSecondary} style={{ marginTop: 2 }}>
        {body}
      </UiText>
    </View>
  );
}
