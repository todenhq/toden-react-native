import React from 'react';
import { View } from 'react-native';

import { radius } from '../config/theme';
import { useTheme } from './runtime';
import { UiText } from './Typography';
import { Icon } from './Icon';
import { DocumentPreview } from './DocumentPreview';
import { PreviewSkeleton } from './PreviewSkeleton';
import { useRestoredPreview } from './useRestoredPreview';
import { UPLOADED_PAGE_HEIGHT, UPLOADED_PAGE_WIDTH } from '../lib/uploadedDocumentPage';
import { uploadedPageView } from '../lib/restoredMedia';

export { UPLOADED_PAGE_HEIGHT, UPLOADED_PAGE_WIDTH, uploadedPreview } from '../lib/uploadedDocumentPage';

// ---------------------------------------------------------------------------
// An uploaded document beside its name: a small page, ticked on its bottom-end
// corner. A photo stands straight as the document's card (DocumentPreview: tap
// it to see it larger, zoom and turn it); a PDF, or a page whose photo did not
// survive a remount, is the tilted white page with the file glyph. One page
// for proof of address, supporting documents and company documents (user,
// 2026-12-11), as the web and Flutter SDKs draw it.
//
// An upload that came back with a resumed session has no local file: given
// its `mediaId`, the page fetches its picture from the server
// (lib/restoredMedia.ts), pulsing in the page's size meanwhile, and falls back
// to the ticked page if it cannot load.
// ---------------------------------------------------------------------------

/** The success tick on the page's corner, ringed in the colour behind it. */
function PageTick({ ringColor }: { ringColor: string }): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        end: -8,
        bottom: -8,
        width: 28,
        height: 28,
        borderRadius: 14,
        borderWidth: 3,
        borderColor: ringColor,
        backgroundColor: colors.success,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name="check" size={14} color="#FFFFFF" strokeWidth={2.4} />
    </View>
  );
}

export function UploadedDocumentPage({
  preview,
  mediaId = null,
  name,
  ringColor,
  ticked = true,
}: {
  /** The picked file's local URI and kind; null once a remount lost it. */
  preview: { uri: string; isPdf: boolean } | null;
  /** The upload's id: a restored one's picture is fetched (a fresh one is never asked for). */
  mediaId?: string | null;
  /** What the document is, for the viewer's title and the spoken label. */
  name: string;
  /** The colour behind the page, so the tick sits cut out of it. Defaults to the soft card's. */
  ringColor?: string;
  /** The tick on its corner; off while a photo is still being saved (lib/photoSave.ts). */
  ticked?: boolean;
}): React.ReactElement {
  const { colors } = useTheme();
  const ring = ringColor ?? colors.surfaceSoft;
  const view = uploadedPageView(preview, useRestoredPreview(mediaId));
  if (view.kind === 'loading') {
    return (
      <View>
        <PreviewSkeleton style={{ width: UPLOADED_PAGE_WIDTH, height: UPLOADED_PAGE_HEIGHT, borderRadius: radius.xs }} />
        {ticked ? <PageTick ringColor={ring} /> : null}
      </View>
    );
  }
  if (view.kind === 'photo') {
    return (
      <View>
        <DocumentPreview
          source={{ uri: view.uri }}
          name={name}
          aspect={UPLOADED_PAGE_WIDTH / UPLOADED_PAGE_HEIGHT}
          width={UPLOADED_PAGE_WIDTH}
          rounded="soft"
        />
        {ticked ? <PageTick ringColor={ring} /> : null}
      </View>
    );
  }
  return (
    <View
      style={{
        width: UPLOADED_PAGE_WIDTH,
        height: UPLOADED_PAGE_HEIGHT,
        borderRadius: radius.xs,
        backgroundColor: '#FFFFFF',
        transform: [{ rotate: '-2deg' }],
        shadowColor: '#000000',
        shadowOpacity: 0.1,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 3 },
        elevation: 3,
      }}
    >
      <View
        style={{
          flex: 1,
          borderRadius: radius.xs,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#F7F8FA',
        }}
      >
        <Icon name="file-text" size={28} color="#8A91A1" />
        {view.kind === 'pdf' ? (
          <UiText variant="bodySmall" color="#646C7D" style={{ fontSize: 10, fontWeight: '600', marginTop: 4 }}>
            PDF
          </UiText>
        ) : null}
      </View>
      {ticked ? <PageTick ringColor={ring} /> : null}
    </View>
  );
}
