import React, { useState } from 'react';
import type { ImageSourcePropType } from 'react-native';

import { DocumentTile, type DocumentTileProps } from './DocumentTile';
import { DocumentViewer } from './DocumentViewer';
import { viewLargerLabel } from './documentReviewCopy';
import { useText } from '../i18n/useText';
import { useFlowLanguage } from '../i18n/useFlowLanguage';

// ─── One previewed document: its tile, and the viewer it opens ───────────────
//
// Every place that shows back a document photo the person captured or chose
// draws it with this (or, for two sides, DocumentReview, which shares one
// viewer between them): the same card, the same viewer, so a photo reads and
// behaves the same on every step. A PDF keeps its own file preview.

export function DocumentPreview({
  source,
  name,
  showLabel = false,
  side,
  ...tile
}: Omit<DocumentTileProps, 'onPress' | 'accessibilityLabel' | 'label' | 'source'> & {
  source: ImageSourcePropType;
  /** What the document is ("Front", "Bank statement"): the viewer's title and the spoken label. */
  name: string;
  /** Show the name as the caption above the card. */
  showLabel?: boolean;
  /** A side of the ID, which has its own spoken sentence. */
  side?: 'front' | 'back';
}): React.ReactElement {
  const t = useText();
  const { code: language } = useFlowLanguage();
  const [open, setOpen] = useState(false);
  return (
    <>
      <DocumentTile
        {...tile}
        source={source}
        label={showLabel ? name : null}
        accessibilityLabel={viewLargerLabel(name, t, language, side)}
        onPress={() => setOpen(true)}
      />
      {open ? (
        <DocumentViewer items={[{ id: 'document', label: name, source }]} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}
