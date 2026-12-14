import React from 'react';

import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { CountryFlag } from '../components/CountryFlag';
import { UploadedDocumentCard } from '../components/UploadedDocumentCard';

// ---------------------------------------------------------------------------
// Proof of Address after the upload: the shared uploaded card
// (components/UploadedDocumentCard, which the supporting and company
// documents use too), with where the document is from and what kind it is
// under its name. Mirrors the web SDK's steps/PoaUploadedCard.tsx. The picked
// file's local URI is kept for the thumbnail (the only way to catch "wrong
// photo from the camera roll"); a resumed session's upload has none and its
// picture is fetched by its media id (lib/restoredMedia.ts); otherwise, after
// a remount, a page glyph stands in.
// ---------------------------------------------------------------------------

/** The card after a file: the document, what it is, and a way to change it. */
export function PoaUploadedCard({
  preview,
  mediaId = null,
  fileName,
  typeLabel,
  country,
  onReplace,
  onRemove,
}: {
  preview: { uri: string; isPdf: boolean } | null;
  /** The upload's id, so a restored one shows its picture from the server. */
  mediaId?: string | null;
  fileName: string | null;
  typeLabel: string;
  country: string | null;
  onReplace: () => void;
  onRemove: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  return (
    <UploadedDocumentCard
      preview={preview}
      mediaId={mediaId}
      fileName={fileName}
      label={typeLabel}
      detail={
        <>
          {country ? <CountryFlag country={country} size={16} /> : null}
          <UiText variant="bodySmall" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
            {typeLabel}
          </UiText>
        </>
      }
      onReplace={onReplace}
      onRemove={onRemove}
    />
  );
}
