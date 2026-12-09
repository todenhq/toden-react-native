import React from 'react';
import { View } from 'react-native';

import { spacing } from '../config/theme';
import { UiButton } from '../components/UiButton';
import { VerifiedNotice } from '../components/VerifiedNotice';
import { useText } from '../i18n/useText';

/**
 * Shown when the user returns to a contact step they already passed: the
 * confirmation card plus Continue. Mirrors the web SDK's verified branch and
 * Flutter's ContactVerifiedView.
 */
export function ContactVerifiedPanel({
  isEmail,
  destination,
  onContinue,
}: {
  isEmail: boolean;
  /** The verified address/number, when known — shown verbatim, like web. */
  destination?: string;
  onContinue: () => void;
}): React.ReactElement {
  const t = useText();
  return (
    <View>
      <VerifiedNotice
        label={
          destination
            ? t('contact.verified', { destination })
            : t(isEmail ? 'contact.verified.email' : 'contact.verified.phone')
        }
      />
      <View style={{ height: spacing.md }} />
      <UiButton label={t('common.continue')} onPress={onContinue} />
    </View>
  );
}
