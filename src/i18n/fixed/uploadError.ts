// ---------------------------------------------------------------------------
// Fixed texts for the upload error sheet (components/UploadErrorSheet.tsx): the
// kind of failure as its title, what to do as its line, and its two buttons
// (lib/uploadError.ts classifies the failure). Not customisable. The same keys
// and wording as the web and Flutter SDKs.
// ---------------------------------------------------------------------------

/** Key to its English wording. */
export const UPLOAD_ERROR_FIXED_TEXTS: Readonly<Record<string, string>> = {
  'uploadError.offline.title': 'No internet connection',
  'uploadError.offline.body': 'Check your connection and try again. Your document has not been sent.',
  'uploadError.timeout.title': 'The upload took too long',
  'uploadError.timeout.body':
    'Your connection may be slow. Try again, or move somewhere with a stronger signal. Your document has not been sent.',
  'uploadError.tooLarge.title': 'File too large',
  'uploadError.tooLarge.body': 'This file is bigger than we can accept. Choose a smaller file or take a photo instead.',
  'uploadError.fileType.title': 'File type not supported',
  'uploadError.fileType.body': 'We cannot read this kind of file. Choose a photo (JPG, PNG or WebP) or a PDF.',
  'uploadError.server.title': 'Our server could not take it',
  'uploadError.server.body': 'Something went wrong on our side. Try again in a moment.',
  'uploadError.other.title': 'Upload failed',
  'uploadError.other.body': 'Your document could not be sent. Try again.',
  'uploadError.retry': 'Try again',
  'uploadError.close': 'Close',
  'uploadError.chooseAnother': 'Choose another file',
};
