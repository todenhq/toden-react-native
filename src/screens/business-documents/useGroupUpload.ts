import { useCallback, useRef, useState } from 'react';

import { useFlowState, useVerificationStore } from '../../components/runtime';
import { withRetry } from '../../services/retry';
import { compressDocumentImage } from '../../services/mediaCompress';
import type { UploadCapture } from '../../services/api-types';
import { withGroupUpload, type BusinessDocumentGroup } from '../../config/businessDocumentGroups';
import { useBusinessDocumentAttach, type AttachableSlot } from '../useBusinessDocumentAttach';
import { useText } from '../../i18n/useText';
import { readsDocumentPeople } from '../../config/documentPeople';
import { useVerificationConfig } from '../../components/runtime';
import { recordUploadFailure } from '../../lib/step-log';
import { uploadRefusalText } from '../../services/uploadErrors';
import { useUploadErrorSheet } from '../../components/UploadErrorSheet';
import { groupDocumentOf, type PickedSample } from '../../lib/sampleDocuments';
import type { BusinessDocumentKey } from '../../types/business';

// ---------------------------------------------------------------------------
// Uploading and removing a group's document. Each file uploads at once (type
// 'business_document'); the group then holds that one document, replacing any
// it had. The applicant never says which document it is: the upload names its
// group, and the server recognises the document from its text. Until then its
// `type` is the group's first document. Uploads ride flow state as
// `[{ type, group, mediaId, fileName, size }]`. Mirrors the web SDK's
// use-group-upload.
// ---------------------------------------------------------------------------

/** What the picker hands back to the uploader: the group being filled. */
export interface GroupSlot extends AttachableSlot {
  group: BusinessDocumentGroup;
}

/** The slot for a group. Its key names a photo taken with the camera. */
export function groupSlot(group: BusinessDocumentGroup): GroupSlot {
  return { key: group.key.replace(/_/g, '-'), label: group.title, group };
}

/**
 * `chooseAnother` is the step's own file choice for a group, offered by the
 * upload error sheet when the file itself was refused.
 */
export function useGroupUpload(chooseAnother?: (slot: GroupSlot) => void) {
  const store = useVerificationStore();
  const config = useVerificationConfig();
  const t = useText();
  const uploads = useFlowState((s) => s.businessApplication.documents);
  /** The group whose file is uploading. */
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A failed upload opens the error sheet (components/UploadErrorSheet); the
  // step renders `uploadErrorSheet`. Try again sends the same file, a camera
  // photo through its own retry. Filled in below, once those exist.
  const { show: showUploadError, sheet: uploadErrorSheet } = useUploadErrorSheet();
  const failed = useRef({ retryPhoto: () => {}, chooseAnother });
  failed.current.chooseAnother = chooseAnother;

  /**
   * Read the upload for the people it names, in the background, so the
   * key-people step opens with them. Best-effort: any failure leaves the step
   * as it always was, and the document is checked again at submission.
   * Mirrors the web SDK's use-group-upload.
   */
  const readPeople = useCallback((group: BusinessDocumentGroup, mediaId: string) => {
    const s = store.getState();
    const country = s.business.country || config.business?.country;
    if (!s.sessionId || !country || !readsDocumentPeople(config.business, group)) return;
    s.documentPeopleRead({ type: 'DOCUMENT_PEOPLE_READING', payload: { mediaId } });
    const number = s.business.registrationNumber.trim();
    const name = s.business.registrationName.trim();
    s.api
      .businessDocumentPeople({
        sessionId: s.sessionId,
        mediaId,
        group: group.key,
        country,
        ...(number ? { registrationNumber: number } : {}),
        ...(name ? { registrationName: name } : {}),
      })
      .then((res) =>
        store.getState().documentPeopleRead({
          type: 'DOCUMENT_PEOPLE_READ',
          payload: { mediaId, people: res.read ? (res.people ?? []) : null },
        }),
      )
      .catch(() =>
        store.getState().documentPeopleRead({ type: 'DOCUMENT_PEOPLE_READ', payload: { mediaId, people: null } }),
      );
  }, [store, config]);

  const attach = useCallback(
    async (
      slot: GroupSlot,
      uri: string,
      mimeType: string | undefined,
      name: string,
      capture: UploadCapture,
      size?: number,
      /** A Sandbox sample picked in place of a file: sent by its id, filed as the document it is. */
      sample?: { id: string; type: BusinessDocumentKey },
    ): Promise<boolean> => {
      setUploading(slot.group.key);
      setError(null);
      try {
        // A PDF is passed through untouched: re-encoding would destroy the
        // text the server reads off it. A sample is never sent, so never re-encoded.
        const isPdf = (mimeType ?? '').toLowerCase().startsWith('application/pdf');
        const finalUri = isPdf || sample ? uri : await compressDocumentImage(uri).catch(() => uri);
        const mediaId = await withRetry(() =>
          store.getState().api.upload(
            { uri: finalUri, type: mimeType, name },
            'business_document',
            sample ? { sampleId: sample.id } : { capture },
          ),
        );
        // Preview details ride the RECORD so the thumbnail survives leaving
        // the step; screen-local state dies with the component.
        const current = store.getState().businessApplication.documents;
        store.getState().setBusinessDocuments(
          withGroupUpload(slot.group, current, {
            type: sample?.type ?? slot.group.types[0]!.key,
            group: slot.group.key,
            mediaId,
            fileName: name,
            ...(typeof size === 'number' ? { size } : {}),
            ...(isPdf ? { isPdf: true } : { previewUri: finalUri }),
          }),
        );
        readPeople(slot.group, mediaId);
        return true;
      } catch (e) {
        recordUploadFailure('business_document');
        setError(uploadRefusalText(e, t('business.documents.errorUpload'), t));
        showUploadError(e, {
          retry: () =>
            capture === 'camera' ? failed.current.retryPhoto() : void attach(slot, uri, mimeType, name, capture, size, sample),
          ...(failed.current.chooseAnother ? { chooseAnother: () => failed.current.chooseAnother?.(slot) } : {}),
        });
        return false;
      } finally {
        setUploading(null);
      }
    },
    [store, readPeople, t, showUploadError],
  );

  const pickers = useBusinessDocumentAttach<GroupSlot>(attach, setError);

  /**
   * A Sandbox sample (components/SampleDocumentAction): shown like a picked
   * file, sent by its id, filed as the group's document it is, and read for
   * its people as any upload is. Mirrors the web SDK's takeSample.
   */
  const takeSample = useCallback(
    (group: BusinessDocumentGroup, { sample, uri }: PickedSample): Promise<boolean> => {
      const type = groupDocumentOf(sample, group.types.map((x) => x.key)) as BusinessDocumentKey | null;
      return attach(groupSlot(group), uri, 'image/jpeg', `${sample.id}.jpg`, 'upload', undefined, {
        id: sample.id,
        type: type ?? group.types[0]!.key,
      });
    },
    [attach],
  );
  failed.current.retryPhoto = pickers.retryPhoto;

  const { discardPhoto } = pickers;
  const remove = useCallback(
    (group: BusinessDocumentGroup) => {
      setError(null);
      discardPhoto();
      const current = store.getState().businessApplication.documents;
      store.getState().setBusinessDocuments(
        current.filter((d) => !group.types.some((x) => x.key === d.type)),
      );
    },
    [store, discardPhoto],
  );

  return {
    uploads,
    uploading,
    error,
    clearError: () => setError(null),
    remove,
    takeSample,
    /** The upload error sheet, rendered once by the step. */
    uploadErrorSheet,
    ...pickers,
  };
}

export type GroupUpload = ReturnType<typeof useGroupUpload>;
