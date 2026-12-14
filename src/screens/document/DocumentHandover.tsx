import React from 'react';

import { documentHandoverCopy } from '../../components/documentReviewCopy';
import { inSentence } from '../../components/readyPrimerContent';
import { useText } from '../../i18n/useText';
import { SubmittedWaiting } from '../SubmittedWaiting';

/**
 * What the step shows while a scan moves straight on, with the review screen
 * switched off: the photo is uploading and being checked, and there is nothing
 * to do. A problem brings the review back; a pass shows the tick first.
 */
export function DocumentHandover({
  retryInfo,
  documentName,
  passed = false,
}: {
  retryInfo: { attempt: number; total: number } | null;
  /** The chosen ID's short name, so the title names it: "Checking your passport". */
  documentName?: string;
  /** The check said yes: the tick shows for the hold before the step moves on. */
  passed?: boolean;
}): React.ReactElement {
  const t = useText();
  const copy = documentHandoverCopy(t, documentName);
  // Once the check passes, the words say so with the tick: the photos are
  // uploaded and checked, not still being checked (user, 2026-12-11).
  if (passed) {
    return (
      <SubmittedWaiting
        title={t('uploadDocument.handover.passedTitle', {
          document: inSentence(documentName ?? t('idType.name.document')),
        })}
        description={t('uploadDocument.handover.passedDescription')}
        passed
      />
    );
  }
  return (
    <SubmittedWaiting
      title={copy.title}
      description={
        retryInfo
          ? t('uploadDocument.review.retrying', { attempt: retryInfo.attempt, total: retryInfo.total })
          : copy.description
      }
      passed={passed}
    />
  );
}
