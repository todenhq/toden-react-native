import React from 'react';
import { Linking, Platform, View } from 'react-native';

import { PRIVACY_URL, TERMS_URL } from '../../config/brand';
import { useFlowState, useVerificationConfig, useTheme } from '../../components/runtime';
import { UiText } from '../../components/Typography';
import { consentLegalNotice, PRIVACY_LABEL_KEY, TERMS_LABEL_KEY } from './legal';
import { useText } from '../../i18n/useText';

// The consent notice above Continue. Consent is given by ACTING now, so the
// notice sits immediately above the button it describes: adjacency is what
// makes it informed. The biometric sentence is DERIVED (consent/model.ts), and
// the Myaza Trust disclosure appears only when the org's own logo replaces
// Myaza's in the footer (consent/legal.ts).

/** The iOS link's own line height, tight under the 12pt text. */
const LINK_LINE_HEIGHT = 14;
/** How far the iOS link box is lowered so its words sit on the sentence's baseline. */
const LINK_DROP = 4;

export function ConsentLegalNotice({
  isBusiness,
  capturesFace,
  recordsVideo,
}: {
  isBusiness: boolean;
  capturesFace: boolean;
  recordsVideo: boolean;
}): React.ReactElement {
  const { colors } = useTheme();
  const config = useVerificationConfig();
  const branding = useFlowState((s) => s.serverConfig.branding);
  const t = useText();
  const parts = consentLegalNotice({
    isBusiness,
    capturesFace,
    recordsVideo,
    attribution: branding?.trustAttribution,
    workflowCompanyName: config.appearance?.companyName,
    brandingCompanyName: branding?.companyName,
  }, t);
  const open = (url: string) => () => void Linking.openURL(url).catch(() => undefined);
  const link = (label: string, url: string, key: number): React.ReactElement =>
    Platform.OS === 'ios' ? (
      // iOS draws a text underline on the baseline of this font and cuts it
      // around every letter (skip ink), so the words looked dotted. The
      // underline is a 1pt rule under an inline box instead; the box sits on
      // the baseline, so it is lowered by the room under the words to keep
      // them on the line with the rest of the sentence.
      <View
        key={key}
        style={{
          borderBottomWidth: 1,
          borderBottomColor: colors.textDark,
          transform: [{ translateY: LINK_DROP }],
        }}
      >
        <UiText
          variant="bodySmall"
          color={colors.textDark}
          style={{ fontWeight: '500', lineHeight: LINK_LINE_HEIGHT }}
          accessibilityRole="link"
          onPress={open(url)}
        >
          {label}
        </UiText>
      </View>
    ) : (
      <UiText
        key={key}
        variant="bodySmall"
        color={colors.textDark}
        style={{ fontWeight: '500', textDecorationLine: 'underline' }}
        accessibilityRole="link"
        onPress={open(url)}
      >
        {label}
      </UiText>
    );

  return (
    <UiText variant="bodySmall" style={{ lineHeight: 18 }}>
      {parts.map((part, i) =>
        part.kind === 'terms'
          ? link(t(TERMS_LABEL_KEY), TERMS_URL, i)
          : part.kind === 'privacy'
            ? link(t(PRIVACY_LABEL_KEY), PRIVACY_URL, i)
            : part.text,
      )}
    </UiText>
  );
}
