import { readFileSync } from 'fs';
import { join } from 'path';

// The address screens drawn as the chip intro is (user, 2026-12-02): the hero
// in soft rings, one soft grouped card with round tinted tiles and hairlines
// (BackgroundAskParts AskReasons).

const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');

describe('the address intro', () => {
  it('numbers its three steps on their tiles', () => {
    expect(read('screens/address/AddressIntroGate.tsx')).toContain(
      '<AskReasons reasons={reasonsFor(background, t)} numbered />',
    );
    expect(read('screens/BackgroundAskParts.tsx')).toMatch(/numbered \? \([\s\S]*?\{i \+ 1\}/);
  });
});

describe('the saved address sheet', () => {
  const parts = read('screens/address/AddressBookParts.tsx');

  it('opens with the hero in its rings, left-aligned', () => {
    expect(parts).toContain('<SheetIntro icon={icon} title={title} description={description} />');
    expect(parts).not.toContain("textAlign: 'center'");
  });

  it('puts the email in a tinted note and the addresses in one soft card', () => {
    expect(read('screens/address/SavedAddressSheet.tsx')).toContain('<SheetNote icon="mail"');
    expect(parts).toContain('backgroundColor: colors.surfaceSoft');
    expect(parts).toContain('StyleSheet.hairlineWidth');
  });
});

describe('the success screen’s address check', () => {
  const card = read('components/PresenceBlocks.tsx');

  it('is the soft grouped card, its steps keeping when each happens, the first done', () => {
    expect(card).toContain('<AskReasons reasons={steps(t)} />');
    expect(card).toMatch(/stage: t\('address\.presence\.step1\.stage'\)[\s\S]*?done: true/);
    expect(card).not.toContain("textTransform: 'uppercase'");
    expect(card).toContain('<LiveDot />');
  });
});
