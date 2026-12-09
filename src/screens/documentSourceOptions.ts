import type { MediaSourceOption } from '../components/MediaSourceSheet';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

// The sources offered for a document, one list for every step that takes one
// (proof of address, supporting documents, company documents), so uploading
// feels the same everywhere in the flow.
//
// "Choose a file" needs `expo-document-picker`, an optional peer. Offering it in
// an app built without the package is a dead end: the applicant taps it, the
// sheet closes and they read an error about the app. So the option is left out
// and the two sources that always work remain.

//
// `withCamera: false` leaves the camera out, for a document the workflow wants
// as a file or photo already on the device (supporting documents' `file`).
export function documentSourceOptions(
  sources: { choosePhoto: () => void; takePhoto: () => void; chooseFile: () => void },
  canChooseFile: boolean,
  withCamera = true,
  t: TextFn = defaultText,
): MediaSourceOption[] {
  const options: MediaSourceOption[] = [
    {
      icon: 'image',
      label: t('uploadDocument.source.library'),
      caption: t('uploadDocument.source.libraryCaption'),
      onPress: sources.choosePhoto,
    },
    {
      icon: 'camera',
      label: t('uploadDocument.source.camera'),
      caption: t('uploadDocument.source.cameraCaption'),
      onPress: sources.takePhoto,
    },
  ];
  if (!withCamera) options.splice(1, 1);
  if (canChooseFile) {
    options.push({
      icon: 'file-text',
      label: t('uploadDocument.source.file'),
      caption: t('uploadDocument.source.fileCaption'),
      onPress: sources.chooseFile,
    });
  }
  return options;
}
