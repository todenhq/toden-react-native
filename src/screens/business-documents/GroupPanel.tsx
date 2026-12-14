import React from 'react';
import { View } from 'react-native';

import { radius, spacing } from '../../config/theme';
import { useTheme } from '../../components/runtime';
import { UiText } from '../../components/Typography';
import { groupUpload, type BusinessDocumentGroup } from '../../config/businessDocumentGroups';
import { DocumentUploadCard } from './DocumentUploadCard';
import { AcceptedDocuments, GroupNumber } from './GroupCardParts';
import { businessDocumentsCopy } from './copy';
import { OptionalTag } from '../../components/UiField';
import { spokenFieldName } from '../../config/fieldState';
import { useText } from '../../i18n/useText';
import { groupSlot, type GroupSlot, type GroupUpload } from './useGroupUpload';
import { pendingFor } from '../../lib/photoSave';
import { SampleDocumentAction } from '../../components/SampleDocumentAction';
import { StepFooter } from '../../components/StepFooter';

// ---------------------------------------------------------------------------
// The open group's card, in front of the carousel: its number, title, whether
// it is required and where it sits ("2 of 4"), the documents it accepts (any
// one of them, each with how recent it must be) as a short list, then a tall
// upload area. There is nothing to choose: the server recognises the document
// from its own text. Mirrors the web SDK's business-documents/GroupPanel.
// ---------------------------------------------------------------------------

export function GroupPanel({
  group,
  number,
  total,
  docs,
  onPick,
  onUpload,
}: {
  group: BusinessDocumentGroup;
  number: number;
  total: number;
  docs: GroupUpload;
  /** Open the source sheet (Replace). */
  onPick: (slot: GroupSlot) => void;
  /** The "Upload a file" tile: the source sheet without the camera. Default onPick. */
  onUpload?: (slot: GroupSlot) => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const COPY = businessDocumentsCopy(t);
  const uploaded = groupUpload(group, docs.uploads);
  const slot = groupSlot(group);
  const pending = pendingFor(docs.pendingPhoto, slot.key);

  return (
    <View
      style={{
        padding: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.primary200,
        backgroundColor: colors.background,
        shadowColor: '#070330',
        shadowOpacity: 0.12,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
        elevation: 3,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4 }}>
        <GroupNumber number={number} />
        <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', rowGap: spacing.xs }}>
          {/* The SDK's label convention (user decision 2026-12-11): a required
              group's title is plain, spoken "Required"; an optional one carries
              the "Optional" pill. */}
          <UiText
            variant="heading3"
            accessibilityRole="header"
            accessibilityLabel={spokenFieldName(
              group.title,
              group.required ? null : t('business.optional'),
              group.required,
              t('general.field.required'),
            )}
            style={{ flexShrink: 1 }}
          >
            {group.title}
          </UiText>
          {group.required ? null : <OptionalTag text={t('business.optional')} />}
        </View>
        {total > 1 ? (
          <UiText variant="bodySmall" color={colors.textMuted} style={{ fontWeight: '500', fontVariant: ['tabular-nums'] }}>
            {COPY.progress(number, total)}
          </UiText>
        ) : null}
      </View>

      <AcceptedDocuments group={group} />

      <View style={{ marginTop: spacing.md }}>
        <DocumentUploadCard
          title={group.title}
          fileName={uploaded?.fileName ?? null}
          size={uploaded?.size}
          previewUri={uploaded?.previewUri ?? null}
          isPdf={uploaded?.isPdf === true}
          mediaId={uploaded?.mediaId ?? null}
          uploading={docs.uploading === group.key}
          // A photo just taken: shown at once, saved behind it (lib/photoSave.ts).
          pendingPhoto={pending}
          onRetryPhoto={() => {
            docs.clearError();
            docs.retryPhoto();
          }}
          onRetakePhoto={() => {
            docs.clearError();
            docs.retakePhoto();
          }}
          onChoose={() => onPick(slot)}
          // The empty card's two tiles (2026-12-12): the SDK's camera, and
          // the source sheet without it, as proof of address.
          onTakePhoto={() => void docs.takePhoto(slot)}
          onUpload={() => (onUpload ?? onPick)(slot)}
          onReplace={() => onPick(slot)}
          onRemove={() => docs.remove(group)}
        />
      </View>

      {docs.error ? (
        <UiText
          variant="bodySmall"
          color={colors.error}
          accessibilityLiveRegion="polite"
          style={{ marginTop: spacing.sm }}
        >
          {docs.error}
        </UiText>
      ) : null}

      {/* Sandbox and Development only: one of the server's sample company
          pages, filtered to the documents this group accepts, pinned above
          "Protected by" (components/StepFooter) as the other document steps
          have it (2026-12-12). Draws nothing in Production or when no sample
          fits the group. Mirrors the web SDK's GroupPanel. */}
      {!uploaded && !pending ? (
        <StepFooter>
          <SampleDocumentAction
            input={{ type: 'business_document', documents: group.types.map((type) => type.key) }}
            disabled={docs.uploading === group.key}
            onPick={([picked]) => {
              if (picked) void docs.takeSample(group, picked);
            }}
          />
        </StepFooter>
      ) : null}
    </View>
  );
}
