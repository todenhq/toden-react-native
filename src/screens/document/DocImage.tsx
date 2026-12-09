import React from 'react';

import { DocumentPreview } from '../../components/DocumentPreview';

/**
 * One captured side on its own (the two-sided flow's front, before the back
 * is taken): the review's card, with its name above it, opening the viewer.
 */
export function DocImage({
  uri,
  label,
  aspect = 1.586,
}: {
  uri: string;
  /** The side's name ("Front"): the caption, and what the viewer is titled. */
  label: string;
  /** Width over height of the document; a NIN slip is longer than a card. */
  aspect?: number;
}): React.ReactElement {
  return <DocumentPreview testID="kyc.review.front" source={{ uri }} aspect={aspect} name={label} side="front" showLabel />;
}
