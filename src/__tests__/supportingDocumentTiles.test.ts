import { readFileSync } from 'fs';
import { join } from 'path';

import { supportingTileCapture } from '../lib/supportingDocumentTiles';

// ─── "Take a photo" and "Upload", side by side ───────────────────────────────
//
// The open supporting document's single upload tile is now proof of address's
// two tiles (user, 2026-12-12: "divide this into 2, one side should say take a
// photo, the other one should say upload"). The web SDK's
// supporting-document-tiles.test.tsx and Flutter's
// supporting_document_tiles_test pin the same.

const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');

describe('which tiles a document gets', () => {
  it('both for a file or a photo, and for the upload half of a signature', () => {
    expect(supportingTileCapture('upload')).toBe('both');
    expect(supportingTileCapture(undefined)).toBe('both');
    expect(supportingTileCapture('draw_or_upload')).toBe('both');
  });

  it('the camera alone for a photo taken now, the upload alone for a file only', () => {
    expect(supportingTileCapture('camera')).toBe('camera');
    expect(supportingTileCapture('file')).toBe('file');
  });
});

describe('proof of address\'s tiles', () => {
  const parts = read('screens/ProofOfAddressParts.tsx');

  it('draw the camera only when photos are allowed, and the upload only when files are', () => {
    expect(parts).toContain("{capture !== 'file' ? (");
    expect(parts).toContain("{capture !== 'camera' ? (");
    // A file-only document: the upload alone, as a full-width row.
    expect(parts).toContain("row={capture === 'file'}");
  });
});

describe('the empty card', () => {
  const card = read('screens/SupportingDocumentCard.tsx');
  const tiles = card.slice(card.indexOf('<PoaUploadActions'), card.indexOf('/>', card.indexOf('<PoaUploadActions')));

  it('is proof of address\'s two tiles, chosen by the document\'s capture', () => {
    expect(tiles).toContain('capture={supportingTileCapture(capture)}');
    // Only while nothing is provided: the uploaded state keeps its slot.
    expect(card).toContain(') : fileName === null ? (');
  });

  it('Take a photo opens the camera, Upload the upload sheet', () => {
    expect(tiles).toContain('onCamera={onTakePhoto ?? onPick}');
    expect(tiles).toContain('onFile={onUpload ?? onPick}');
    const step = read('screens/SupportingDocumentsStep.tsx');
    expect(step).toContain('onTakePhoto={() => void takePhoto(target)}');
    expect(step).toContain('onUpload={() => uploadInstead(target)}');
    // The upload sheet leaves the camera out: it is its own tile.
    expect(step).toContain("pickingSlot?.capture !== 'file' && !sheetFromCamera");
  });

  it('says what the upload takes under both, and nothing under a camera-only one', () => {
    expect(card).toContain("{!uploading && capture !== 'camera' ? (");
    expect(card).toContain('documentUploadHint(undefined, t)');
  });
});
