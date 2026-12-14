import { readFileSync } from 'fs';
import { join } from 'path';

import { createStepFooterStore } from '../lib/stepFooter';

// ─── "Use a sample document" pinned above "Protected by" ─────────────────────
//
// It sat at the end of the step's scrolling body, under the ready primer's
// button, so a tester had to scroll to find it; Flutter has it fixed above the
// footer (user, 2026-12-12). A step now hands it to StepFooter, which the
// sheet draws between its ScrollView and PoweredBy. The web SDK's
// step-footer-slot test and Flutter's step_footer_sample_test pin the same.
// Only the sample is pinned: the step's own buttons stay in its content.

const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');

describe('the step footer store', () => {
  it('holds each footer once, in the order they arrived, and drops it on leave', () => {
    const store = createStepFooterStore();
    let changes = 0;
    store.subscribe(() => {
      changes += 1;
    });
    store.set(1, 'sample');
    store.set(2, 'other');
    store.set(1, 'sample, re-rendered');
    expect(store.entries()).toEqual([
      { id: 1, node: 'sample, re-rendered' },
      { id: 2, node: 'other' },
    ]);
    store.remove(1);
    expect(store.entries()).toEqual([{ id: 2, node: 'other' }]);
    expect(changes).toBe(4);
  });

  it('does not wake the outlet for the same footer or an unknown leave', () => {
    const store = createStepFooterStore();
    const node = { same: true };
    store.set(1, node);
    const before = store.entries();
    let changes = 0;
    store.subscribe(() => {
      changes += 1;
    });
    store.set(1, node);
    store.remove(9);
    expect(changes).toBe(0);
    expect(store.entries()).toBe(before);
  });

  // 2026-12-12: skipping "Signature specimen" opened "Identity slip". The new
  // card's footer arrives before the old card's leaves, or after: either way
  // each footer removes only its own entry, so the new one stays pinned.
  it('keeps the next card\'s footer whichever of the two cards goes first', () => {
    const store = createStepFooterStore();
    store.set(1, 'signature sample');
    store.set(2, 'identity slip sample');
    store.remove(1);
    expect(store.entries()).toEqual([{ id: 2, node: 'identity slip sample' }]);

    const other = createStepFooterStore();
    other.set(1, 'signature sample');
    other.remove(1);
    other.set(2, 'identity slip sample');
    expect(other.entries()).toEqual([{ id: 2, node: 'identity slip sample' }]);
  });

  it('stops telling a listener that left', () => {
    const store = createStepFooterStore();
    let changes = 0;
    const leave = store.subscribe(() => {
      changes += 1;
    });
    leave();
    store.set(1, 'sample');
    expect(changes).toBe(0);
  });
});

describe('where the sheet draws it', () => {
  const sheet = read('components/VerificationSheet.tsx');

  it('between the scrolling body and PoweredBy, outside the ScrollView', () => {
    const scrollEnd = sheet.lastIndexOf('</ScrollView>');
    const outlet = sheet.indexOf('<StepFooterOutlet');
    const poweredBy = sheet.indexOf('<PoweredBy');
    expect(scrollEnd).toBeGreaterThan(0);
    expect(outlet).toBeGreaterThan(scrollEnd);
    expect(poweredBy).toBeGreaterThan(outlet);
  });

  it('not over a full-screen camera, which hides PoweredBy too', () => {
    expect(sheet).toContain('{immersive ? null : <StepFooterOutlet store={footer} />}');
  });

  it('gives both body layouts the store', () => {
    expect(sheet.match(/<StepFooterContext\.Provider value=\{footer\}>\{children\}<\/StepFooterContext\.Provider>/g)).toHaveLength(2);
  });
});

describe('every step that offers a sample pins it', () => {
  /** The source just before each `<SampleDocumentAction` in a file. */
  const offers = (rel: string): string[] => {
    const source = read(rel);
    const found: string[] = [];
    for (let at = source.indexOf('<SampleDocumentAction'); at >= 0; at = source.indexOf('<SampleDocumentAction', at + 1)) {
      found.push(source.slice(Math.max(0, at - 200), at));
    }
    return found;
  };

  it.each(['screens/ProofOfAddressStep.tsx', 'screens/SupportingDocumentsStep.tsx', 'screens/business-documents/GroupPanel.tsx'])('%s', (rel) => {
    const found = offers(rel);
    expect(found.length).toBeGreaterThan(0);
    for (const before of found) expect(before).toMatch(/<StepFooter>\s*$/);
  });

  it('the document step: in a StepFooter on every screen that offers it, the intro included', () => {
    const source = read('screens/DocumentCaptureStep.tsx');
    expect(source).toContain('const pinnedSampleOffer = <StepFooter>{sampleOffer}</StepFooter>;');
    expect(source.match(/\{pinnedSampleOffer\}/g)).toHaveLength(4);
    // Never dropped bare into a scrolling body.
    expect(source).not.toMatch(/^\s*\{sampleOffer\}\s*$/m);
  });

  it('the ready primer keeps its button in its scrolling content (user, 2026-12-12)', () => {
    const primer = read('components/ReadyPrimer.tsx');
    expect(primer).not.toContain('StepFooter');
    const button = primer.indexOf("t('primer.readyButton')");
    expect(button).toBeGreaterThan(0);
    expect(button).toBeLessThan(primer.indexOf('</ScrollView>'));
  });

  it('a card draws its sample only while it asks for a file', () => {
    expect(read('screens/SupportingDocumentCard.tsx')).toMatch(
      /\{!pendingPhoto && fileName === null \? sampleAction : null\}/,
    );
  });
});

describe('the action itself is unchanged', () => {
  const action = read('components/SampleDocumentAction.tsx');

  it('draws nothing where no sample fits (outside Sandbox and Development the list is empty)', () => {
    expect(action).toContain('if (fitting.length === 0) return null;');
  });

  it('keeps its flask and words, as a secondary action', () => {
    expect(action).toContain('leadingIcon="flask"');
    expect(action).toContain('variant="ghost"');
    expect(action).toContain("t('uploadDocument.sample.use')");
  });
});
