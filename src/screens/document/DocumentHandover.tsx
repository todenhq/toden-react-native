import React from 'react';

import { documentHandoverCopy } from '../../components/documentReviewCopy';
import { useText } from '../../i18n/useText';
import { SubmittedWaiting } from '../SubmittedWaiting';

/**
 * What the step shows while a scan moves straight on, with the review screen
 * switched off: the photo is uploading and being checked, and there is nothing
 * to do. A problem brings the review back.
 */
export function DocumentHandover({
  retryInfo,
  documentName,
}: {
  retryInfo: { attempt: number; total: number } | null;
  /** The chosen ID's short name, so the title names it: "Checking your passport". */
  documentName?: string;
}): React.ReactElement {
  const t = useText();
  const copy = documentHandoverCopy(t, documentName);
  return (
    <SubmittedWaiting
      title={copy.title}
      description={
        retryInfo
          ? t('uploadDocument.review.retrying', { attempt: retryInfo.attempt, total: retryInfo.total })
          : copy.description
      }
    />
  );
}
