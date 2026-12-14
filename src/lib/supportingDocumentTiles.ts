/**
 * PURE. Which of proof of address's two tiles a supporting document's empty
 * card shows (screens/ProofOfAddressParts PoaUploadActions): "Take a photo"
 * and "Upload" side by side for a document that takes a file or a photo (and
 * for the upload half of a signature that may be uploaded), the camera alone
 * for one that must be photographed there and then, the upload alone for one
 * that must be a file already on the device (user, 2026-12-12). A drawn-only
 * signature has no tiles: it is signed on its pad. The web SDK's
 * steps/supporting-document-tiles.ts and Flutter's supportingTileCapture.
 */
export function supportingTileCapture(
  capture: 'upload' | 'draw' | 'draw_or_upload' | 'camera' | 'file' | undefined,
): 'both' | 'camera' | 'file' {
  if (capture === 'camera') return 'camera';
  if (capture === 'file') return 'file';
  return 'both';
}

/**
 * The same rule for any document input (2026-12-12): the company documents
 * ask with no capture setting, so they get both tiles.
 */
export const documentTileCapture = supportingTileCapture;
