import { readFileSync } from 'fs';
import { join } from 'path';

import { UPLOADED_PAGE_HEIGHT, UPLOADED_PAGE_WIDTH, uploadedPreview } from '../lib/uploadedDocumentPage';
import { containSize } from '../lib/documentViewerGeometry';

// One uploaded page everywhere a person adds a document (user, 2026-12-11:
// "let it look like the one from POA, even the file input preview should look
// like that. all SDKs"): proof of address, supporting documents (drawn by
// BusinessDocumentSlot) and company documents show the file as the small
// ticked page beside its name, and the viewer it opens fills its stage.
// Pinned on the source: a row that slipped back to a 48pt thumbnail would
// still render, and only look like the old screen.

const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');

describe('the uploaded page', () => {
  const page = read('components/UploadedDocumentPage.tsx');

  it('is 88 by 114 on every SDK', () => {
    expect(UPLOADED_PAGE_WIDTH).toBe(88);
    expect(UPLOADED_PAGE_HEIGHT).toBe(114);
  });

  it('draws a photo upright as the document card that opens the viewer, ticked', () => {
    expect(page).toContain('<DocumentPreview');
    expect(page).toContain('aspect={UPLOADED_PAGE_WIDTH / UPLOADED_PAGE_HEIGHT}');
    expect(page).toContain('width={UPLOADED_PAGE_WIDTH}');
    // The photo, the tilted page and a restored picture's skeleton (lib/restoredMedia.ts).
    expect(page.match(/<PageTick ringColor=\{ring\} \/>/g)).toHaveLength(3);
  });

  it('draws a PDF or a lost preview as the tilted white page, ticked on its bottom-end corner', () => {
    expect(page).toContain("transform: [{ rotate: '-2deg' }]");
    expect(page).toContain("backgroundColor: '#FFFFFF'");
    expect(page).toContain('name="file-text"');
    expect(page).toMatch(/end: -8,\s*bottom: -8,/);
    expect(page).toContain('backgroundColor: colors.success');
  });

  it('reads a row’s picked file as a photo, a PDF or nothing', () => {
    expect(uploadedPreview('file:///a.jpg', false)).toEqual({ uri: 'file:///a.jpg', isPdf: false });
    expect(uploadedPreview(null, true)).toEqual({ uri: '', isPdf: true });
    expect(uploadedPreview('file:///a.pdf', true)).toEqual({ uri: 'file:///a.pdf', isPdf: true });
    expect(uploadedPreview(null, false)).toBeNull();
  });
});

describe('every uploaded row shows the page', () => {
  it.each([
    'components/UploadedDocumentCard.tsx',
    'screens/BusinessDocumentSlot.tsx',
  ])('%s', (rel) => {
    const source = read(rel);
    expect(source).toContain('<UploadedDocumentPage');
    expect(source).not.toMatch(/function (UploadedThumb|Thumb|UploadedPage|PageTick)\b/);
    expect(source).not.toMatch(/THUMB_TILE|width=\{52\}/);
  });

  // 2026-12-12: "the preview should look like the preview from POA". One card
  // (components/UploadedDocumentCard) for proof of address, the supporting
  // documents and the company documents; a signature keeps its signed row.
  it.each([
    'screens/PoaUploadedCard.tsx',
    'screens/SupportingDocumentCard.tsx',
    'screens/business-documents/DocumentUploadCard.tsx',
  ])('%s is proof of address\'s uploaded card', (rel) => {
    const source = read(rel);
    expect(source.match(/<UploadedDocumentCard\b/g)).toHaveLength(1);
    expect(source).not.toContain('<UploadedDocumentPage');
  });

  it('the supporting documents keep the signed row for a signature', () => {
    const card = read('screens/SupportingDocumentCard.tsx');
    expect(card).toContain('<SignedSignatureRow');
    expect(card.indexOf('<SignedSignatureRow')).toBeLessThan(card.indexOf('<UploadedDocumentCard'));
  });

  it('the shared card keeps the media id, the tick and proof of address\'s foot', () => {
    const card = read('components/UploadedDocumentCard.tsx');
    expect(card).toContain('<UploadedDocumentPage preview={preview} mediaId={mediaId} name={label} ringColor={background} ticked={ticked} />');
    expect(card).toContain("label={t('proofOfAddress.replace')}");
    expect(card).toContain("label={t('proofOfAddress.remove')}");
    expect(card).toContain('borderTopWidth: StyleSheet.hairlineWidth');
    expect(read('screens/SupportingDocumentCard.tsx')).toContain('mediaId={mediaId}');
    expect(read('screens/business-documents/DocumentUploadCard.tsx')).toContain('mediaId={mediaId}');
  });

  it('stacks the name and the actions beside the tall page, the actions still labelled', () => {
    const slot = read('screens/BusinessDocumentSlot.tsx');
    expect(slot).toContain("alignItems: 'flex-start'");
    expect(slot).toContain("t('business.documents.replace')");
    expect(slot).toContain("accessibilityLabel={t('business.documents.removeSlot', { document: label })}");
    const card = read('screens/business-documents/DocumentUploadCard.tsx');
    expect(card).toContain('replaceLabel={COPY.replaceLabel(title)}');
    expect(card).toContain('removeLabel={COPY.removeLabel(title)}');
  });
});

describe('the viewer fills its stage', () => {
  it('contains a portrait page and a landscape card in the whole stage, never larger, the shape kept', () => {
    for (const stage of [
      { width: 390, height: 600 },
      { width: 1000, height: 600 },
      { width: 844, height: 220 },
    ]) {
      for (const image of [
        { width: 850, height: 1100 },
        { width: 1586, height: 1000 },
      ]) {
        const c = containSize(image, stage);
        expect(c.width).toBeLessThanOrEqual(stage.width + 0.001);
        expect(c.height).toBeLessThanOrEqual(stage.height + 0.001);
        // One side meets the stage: no margin is kept inside it.
        expect(Math.max(c.width / stage.width, c.height / stage.height)).toBeCloseTo(1);
        expect(c.width / c.height).toBeCloseTo(image.width / image.height);
      }
    }
  });

  it('draws the picture at the stage’s size, contained, and the stage takes the room between the bars', () => {
    const viewer = read('components/DocumentViewer.tsx');
    expect(viewer).toContain('resizeMode="contain"');
    expect(viewer).toContain('style={{ width: stage.width, height: stage.height }}');
    const stage = viewer.slice(viewer.indexOf('  stage: {'), viewer.indexOf('},', viewer.indexOf('  stage: {')));
    expect(stage).toContain('flex: 1');
    expect(stage).not.toMatch(/padding|maxWidth|maxHeight|aspectRatio/);
  });
});
