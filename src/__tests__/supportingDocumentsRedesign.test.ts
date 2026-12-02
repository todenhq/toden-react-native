import { readFileSync } from 'fs';
import { join } from 'path';

// Supporting documents drawn as the chip intro is (user, 2026-12-02).

const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');

describe('a supporting document', () => {
  it('is a soft card with no border, its state on its round tile', () => {
    const card = read('screens/SupportingDocumentCard.tsx');
    expect(card).toContain('borderRadius: radius.lg');
    expect(card).not.toContain('borderWidth: 1');
    const parts = read('screens/supportingDocumentParts.tsx');
    expect(parts).toContain("name={done ? 'badge-check' : 'file-text'}");
    expect(parts).not.toContain("textTransform: 'uppercase'");
  });

  it('asks for the file on a soft surface, not a dashed outline', () => {
    const slot = read('screens/BusinessDocumentSlot.tsx');
    expect(slot).not.toContain('DashedBorder');
    expect(slot).toContain('backgroundColor: `${colors.primary}24`');
  });
});
