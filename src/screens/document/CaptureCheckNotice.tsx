import React from 'react';
import { View } from 'react-native';

import { spacing } from '../../config/theme';
import { UiAlert } from '../../components/UiAlert';
import { UiButton } from '../../components/UiButton';
import { documentReviewCopy } from '../../components/documentReviewCopy';
import { useText } from '../../i18n/useText';
import {
  CAPTURE_CHECK_CHANGE_COUNTRY,
  canContinueAnyway,
  captureProblemMessage,
  captureRetakeLabel,
  captureRetakeSides,
  offersChangeCountry,
  type CaptureProblem,
} from '../../lib/documentCaptureCheck';
import type { DocumentCaptureSide } from '../../services/api-types';

// ─── The review footer when a document photo will not read ───────────────────
//
// Shown in place of Continue after the server's capture check found the
// document from another country than the one picked, cut off at the frame,
// no face on the printed photo or no readable barcode (lib/documentCaptureCheck). The words come from that module so they stay in lockstep with the web and
// Flutter SDKs.
//
// A face or barcode detector can miss, so "Continue anyway" moves on with the
// photos already uploaded. A cut-off document offers no way past: the
// verification would fail it. The first retake is the primary action because
// a retake is the likelier fix. A document from another country offers no way
// past either, and a retake of the same one cannot help, so "Change country"
// leads (when the flow has a country picker to go back to) and the retakes
// follow as secondary actions, for an applicant who photographed the wrong ID.

export function CaptureCheckNotice({
  problems,
  uploadOnly,
  countryName,
  onRetake,
  onChangeCountry,
  onContinueAnyway,
}: {
  problems: readonly CaptureProblem[];
  /** The picked country's name, for the wrong-country message. */
  countryName: string;
  /** The sides were picked from the device, so they are replaced, not retaken. */
  uploadOnly: boolean;
  onRetake: (side: DocumentCaptureSide) => void;
  /** Back to the country picker; null when the flow has none (a locked country). */
  onChangeCountry: (() => void) | null;
  onContinueAnyway: () => void;
}): React.ReactElement {
  const t = useText();
  const title = t('uploadDocument.check.title');
  const continueAnyway = t('common.continueAnyway');
  // Once per kind: two sides with the same problem need one sentence, not two.
  const messages = [...new Set(problems.map((p) => captureProblemMessage(p.kind, countryName)))];
  const sides = captureRetakeSides(problems);
  const changeCountry = offersChangeCountry(problems, onChangeCountry !== null) ? onChangeCountry : null;
  const copy = documentReviewCopy(uploadOnly ? 'upload' : 'scan', true);

  return (
    <View style={{ gap: spacing.sm }}>
      {/* Grouped and announced: the notice replaces the button the applicant
          just pressed, so a screen reader has to say why nothing moved on. */}
      <View
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${title}. ${messages.join(' ')}`}
      >
        <UiAlert variant="warning" title={title} message={messages.join('\n\n')} />
      </View>
      {changeCountry ? (
        <UiButton
          label={CAPTURE_CHECK_CHANGE_COUNTRY}
          leadingIcon="globe"
          accessibilityLabel={CAPTURE_CHECK_CHANGE_COUNTRY}
          accessibilityHint="Goes back to pick the country that issued your ID"
          onPress={changeCountry}
        />
      ) : null}
      {sides.map((side, i) => (
        <UiButton
          key={side}
          label={captureRetakeLabel(side, uploadOnly)}
          variant={i === 0 && !changeCountry ? 'primary' : 'outline'}
          leadingIcon="refresh"
          accessibilityLabel={copy.redoAccessibility(side === 'front' ? 'Front' : 'Back')}
          onPress={() => onRetake(side)}
        />
      ))}
      {canContinueAnyway(problems) ? (
        <UiButton
          label={continueAnyway}
          variant="outline"
          accessibilityLabel={continueAnyway}
          accessibilityHint="Carries on with these photos as they are"
          onPress={onContinueAnyway}
        />
      ) : null}
    </View>
  );
}
