import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { defaultText } from '../i18n/translate';

// The "Required: {document}" pill above the ready primer, the front preview,
// the upload screen and the review was removed (2026-12-01). It repeated the
// sheet heading, which already names the document and, on a two-sided ID, the
// side ("Scan Back Side"), and for a generic ID it read "Required: Document".
// The back's own reminder to turn the card over stays.

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

const SCREENS = [
  'screens/DocumentCaptureStep.tsx',
  'screens/document/CameraPhase.tsx',
  'screens/document/UploadPhase.tsx',
];

describe('document step chrome', () => {
  it.each(SCREENS)('%s draws no required-document pill', (rel) => {
    const source = read(rel);
    expect(source).not.toMatch(/RequiredPill|RequiredDocumentPill/);
    expect(source).not.toContain('Required:');
    expect(source).not.toMatch(/Step [12] of 2/);
  });

  it('keeps the turn-over reminder on the back, in both the camera and the upload screen', () => {
    expect(read('screens/document/CameraPhase.tsx')).toContain("t('uploadDocument.flipBanner')");
    expect(read('screens/document/UploadPhase.tsx')).toContain("t('uploadDocument.upload.turnOver')");
    expect(defaultText('uploadDocument.upload.turnOver')).toBe('Turn the card over and add a photo of the other side');
  });
});
