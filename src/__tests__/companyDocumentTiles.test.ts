import { readFileSync } from 'fs';
import { join } from 'path';

import { documentTileCapture } from '../lib/supportingDocumentTiles';

// ─── Company documents: "Take a photo" and "Upload a file" ───────────────────
//
// The company document card's single tap area is now the two tiles proof of
// address and the supporting documents have (user, 2026-12-12). The web SDK's
// company-document-tiles.test.tsx and Flutter's company_document_tiles_test
// pin the same.

const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');

describe('the company document card', () => {
  const card = read('screens/business-documents/DocumentUploadCard.tsx');
  const tiles = card.slice(card.indexOf('<PoaUploadActions'), card.indexOf('/>', card.indexOf('<PoaUploadActions')));

  it('asks with no capture setting, so it gets both tiles', () => {
    expect(documentTileCapture(undefined)).toBe('both');
    expect(tiles).toContain('capture={documentTileCapture(undefined)}');
  });

  it('empty: the two tiles, with the formats under both', () => {
    expect(card).toContain('documentUploadHint(undefined, t)');
    // The old single tap area is gone.
    expect(card).not.toContain('COPY.tapToChoose');
  });

  it('holding a file: the uploaded card as before, no tiles', () => {
    const uploaded = card.slice(card.indexOf('if (fileName !== null && !uploading) {'), card.indexOf('<PoaUploadActions'));
    expect(uploaded).toContain('<UploadedDocumentCard');
    expect(uploaded).toContain('onReplace={onReplace}');
  });

  it('Take a photo opens the SDK camera, Upload the source sheet without it', () => {
    expect(tiles).toContain('onCamera={onTakePhoto ?? onChoose}');
    expect(tiles).toContain('onFile={onUpload ?? onChoose}');
    const panel = read('screens/business-documents/GroupPanel.tsx');
    expect(panel).toContain('onTakePhoto={() => void docs.takePhoto(slot)}');
    expect(panel).toContain('onUpload={() => (onUpload ?? onPick)(slot)}');
    const step = read('screens/BusinessDocumentsStep.tsx');
    expect(step).toContain('onUpload={uploadInstead}');
    // uploadInstead opens the sheet with the camera left out.
    expect(step).toContain('setSheetFromCamera(true);');
    expect(step).toContain('withCamera={!sheetFromCamera}');
  });
});
