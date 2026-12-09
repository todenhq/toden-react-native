import React, { useRef, useState } from 'react';
import { Platform, View } from 'react-native';

import { radius, spacing } from '../../config/theme';
import { useTheme } from '../../components/runtime';
import { UiText } from '../../components/Typography';
import { UiButton } from '../../components/UiButton';
import { Icon } from '../../components/Icon';
import { withAlpha } from '../../components/UiAlert';
import { documentReviewCopy } from '../../components/documentReviewCopy';
import { useText } from '../../i18n/useText';
import { useFlowLanguage } from '../../i18n/useFlowLanguage';
import { regionCountryName } from '../../config/regions';
import { createExitQueue } from '../../components/viewfinder/photoMode';
import {
  canContinueAnyway,
  captureProblemMessage,
  captureRetakeLabel,
  captureDocumentNoun,
  captureNoticeLayout,
  captureRetakeSides,
  detectedIssuingCountry,
  offersChangeCountry,
  wrongCountryCopy,
  type CaptureProblem,
} from '../../lib/documentCaptureCheck';
import type { DocumentCaptureSide } from '../../services/api-types';
import { NoticeEntrance } from './NoticeEntrance';
import { WrongCountryReminder, WrongCountrySheet } from './WrongCountrySheet';

// ─── The review footer when a document photo will not read ───────────────────
//
// Shown in place of Continue after the server's capture check found the
// document from another country than the one picked, cut off at the frame,
// no face on the printed photo or no readable barcode (lib/documentCaptureCheck).
// The words come from that module so they stay in lockstep with the web and
// Flutter SDKs.
//
// A document from another country is answered in a bottom sheet
// (WrongCountrySheet) that opens with the answer: nothing else about a
// document the verification would decline is worth fixing first, and the way
// on is its own country, another document or another country. Closed without
// an answer, the footer keeps a one-line reminder with "See options" in place
// of Continue (lib/documentCaptureCheck captureNoticeLayout). The other
// problems share one tinted alert.
//
// A face or barcode detector can miss, so "Continue anyway" moves on with the
// photos already uploaded. A cut-off document offers no way past: the
// verification would fail it. The first retake is the primary action because
// a retake is the likelier fix.

/** Amber dark enough to read on the light warning tint (5.7:1 on #FFF1D6). */
const WARNING_INK_LIGHT = '#8A5300';
const ICON_CHIP = 32;

export function CaptureCheckNotice({
  problems,
  uploadOnly,
  idType,
  pickedCountry,
  switchCountry,
  onSwitchCountry,
  onRetake,
  onRetakeDocument,
  onChangeCountry,
  onContinueAnyway,
}: {
  problems: readonly CaptureProblem[];
  /** The sides were picked from the device, so they are replaced, not retaken. */
  uploadOnly: boolean;
  /** The ID type captured, for what the wrong-country sheet calls it. */
  idType: string | null;
  /** The ISO-2 country picked, for the wrong-country words. */
  pickedCountry: string;
  /** Where "Switch to" moves (lib/documentCaptureCheck documentCountrySwitch), or null. */
  switchCountry: string | null;
  onSwitchCountry: () => void;
  onRetake: (side: DocumentCaptureSide) => void;
  /** A fresh capture of every side: another document, not a better photo. */
  onRetakeDocument: () => void;
  /** Back to the country picker; null when the flow has none (a locked country). */
  onChangeCountry: (() => void) | null;
  onContinueAnyway: () => void;
}): React.ReactElement {
  // Up as the answer arrives (the step mounts this afresh for each answer);
  // closed without an answer, the footer keeps the reminder.
  const [sheetOpen, setSheetOpen] = useState(true);
  // An answer closes the sheet FIRST and runs once it has gone: on iOS a
  // retake opens the camera's own modal, which iOS refuses while this one is
  // still leaving (the same queue the photo camera and Leave use).
  const exits = useRef(createExitQueue(Platform.OS === 'ios')).current;
  const t = useText();
  const language = useFlowLanguage().code;
  const layout = captureNoticeLayout(problems, sheetOpen);

  if (layout.inline === 'alert') {
    return (
      <NoticeEntrance>
        <CaptureProblemAlert
          problems={problems}
          uploadOnly={uploadOnly}
          onRetake={onRetake}
          onContinueAnyway={onContinueAnyway}
        />
      </NoticeEntrance>
    );
  }

  const noun = captureDocumentNoun(idType, t);
  const detectedCountry = detectedIssuingCountry(problems);
  const changeCountry = offersChangeCountry(problems, onChangeCountry !== null) ? onChangeCountry : null;
  const countries = {
    pickedCountry,
    pickedName: pickedCountry ? regionCountryName(pickedCountry, language) : '',
    detectedCountry,
    detectedName: detectedCountry ? regionCountryName(detectedCountry, language) : null,
  };
  const copy = wrongCountryCopy({
    noun,
    pickedName: countries.pickedName,
    detectedName: countries.detectedName,
    canSwitch: switchCountry !== null,
    canChangeCountry: changeCountry !== null,
    uploadOnly,
  }, t);
  const closeThen = (action: () => void) => () => exits.leave(() => setSheetOpen(false), action);

  return (
    <>
      <NoticeEntrance>
        <WrongCountryReminder
          title={copy.title}
          detectedCountry={detectedCountry}
          onSeeOptions={() => setSheetOpen(true)}
        />
      </NoticeEntrance>
      <WrongCountrySheet
        visible={layout.sheet}
        onClose={() => setSheetOpen(false)}
        onDismiss={exits.dismissed}
        copy={copy}
        countries={countries}
        noun={noun}
        switchCountry={switchCountry}
        onSwitchCountry={closeThen(onSwitchCountry)}
        onRetakeDocument={closeThen(onRetakeDocument)}
        onChangeCountry={changeCountry ? closeThen(changeCountry) : null}
      />
    </>
  );
}

function CaptureProblemAlert({
  problems,
  uploadOnly,
  onRetake,
  onContinueAnyway,
}: {
  problems: readonly CaptureProblem[];
  uploadOnly: boolean;
  onRetake: (side: DocumentCaptureSide) => void;
  onContinueAnyway: () => void;
}): React.ReactElement {
  const { colors, mode } = useTheme();
  const t = useText();
  const title = t('uploadDocument.check.title');
  const continueAnyway = t('common.continueAnyway');
  // Once per kind: two sides with the same problem need one sentence, not two.
  const messages = [...new Set(problems.map((p) => captureProblemMessage(p.kind, '', t)))];
  const sides = captureRetakeSides(problems);
  const copy = documentReviewCopy(uploadOnly ? 'upload' : 'scan', true, t);
  // The brand amber is a fill colour: on the light tint it is unreadable as
  // text, so the light theme takes a darker amber ink. On the dark tint the
  // amber itself reads well.
  const ink = mode === 'dark' ? colors.warning : WARNING_INK_LIGHT;

  return (
    <View style={{ gap: spacing.sm }}>
      {/* Grouped and announced: the notice replaces the button the applicant
          just pressed, so a screen reader has to say why nothing moved on. */}
      <View
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={t('uploadDocument.check.alertAccessibility', { title, messages: messages.join(' ') })}
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: 12,
          padding: 14,
          borderRadius: (radius.sm + radius.md) / 2,
          borderWidth: 1,
          borderColor: withAlpha(colors.warning, 0.25),
          backgroundColor: colors.warningBg,
        }}
      >
        <View
          style={{
            width: ICON_CHIP,
            height: ICON_CHIP,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: withAlpha(colors.warning, 0.2),
          }}
        >
          <Icon name="triangle-alert" size={16} color={ink} />
        </View>
        <View style={{ flex: 1, minWidth: 0, paddingTop: 5, gap: spacing.sm }}>
          <UiText variant="label" color={ink} style={{ fontWeight: '600', lineHeight: 20 }}>
            {title}
          </UiText>
          {messages.map((message) => (
            <UiText key={message} variant="bodyMedium" color={colors.textDark} style={{ fontSize: 13, lineHeight: 20 }}>
              {message}
            </UiText>
          ))}
        </View>
      </View>
      {sides.map((side, i) => (
        <UiButton
          key={side}
          label={captureRetakeLabel(side, uploadOnly, t)}
          variant={i === 0 ? 'primary' : 'outline'}
          leadingIcon="refresh"
          accessibilityLabel={copy.redoAccessibility(side)}
          onPress={() => onRetake(side)}
        />
      ))}
      {canContinueAnyway(problems) ? (
        <UiButton
          label={continueAnyway}
          variant="outline"
          accessibilityLabel={continueAnyway}
          accessibilityHint={t('uploadDocument.check.continueAnywayHint')}
          onPress={onContinueAnyway}
        />
      ) : null}
    </View>
  );
}
