// The uploaded page's size and preview (components/UploadedDocumentPage.tsx),
// kept pure so they are tested without React Native.

/** The page's size beside its name, and its shape: the same on every SDK. */
export const UPLOADED_PAGE_WIDTH = 88;
export const UPLOADED_PAGE_HEIGHT = 114;

/**
 * A row's picked file as the page's preview: the photo's URI, a PDF (drawn as
 * the page, so the URI does not matter), or null once a remount lost both.
 */
export function uploadedPreview(previewUri: string | null, isPdf: boolean): { uri: string; isPdf: boolean } | null {
  if (isPdf) return { uri: previewUri ?? '', isPdf: true };
  return previewUri ? { uri: previewUri, isPdf: false } : null;
}
