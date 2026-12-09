// The chip read, redesigned with the document scanner (2026-12-02): one ring
// that fills as the read goes, the current step in plain words, and the tick a
// captured side shows once read, in place of a five-line checklist.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { defaultText } from '../i18n/translate';
import { NFC_RING_STEPS, nfcRingProgress } from '../screens/nfc/nfcRingProgress';

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

describe('the chip read ring', () => {
  it('is empty while waiting, halfway into each step as it runs, and full once read', () => {
    expect(nfcRingProgress('waiting')).toBe(0);
    expect(nfcRingProgress('authenticating')).toBeCloseTo(0.5 / NFC_RING_STEPS.length);
    expect(nfcRingProgress('readingDetails')).toBeCloseTo(4.5 / NFC_RING_STEPS.length);
    expect(nfcRingProgress('done')).toBe(1);
  });

  it('is a progress bar to a screen reader, its step said as it starts', () => {
    const ring = read('screens/nfc/NfcReadRing.tsx');
    expect(ring).toMatch(/accessibilityRole="progressbar"/);
    expect(ring).toMatch(/accessibilityValue=\{\{ min: 0, max: 100, now: Math\.round\(progress \* 100\), text: label \}\}/);
    expect(ring).toMatch(/announceForAccessibility\(label\)/);
    expect(ring).toMatch(/tapHaptic\(\);/);
  });

  it('takes over from the illustration once the chip is found', () => {
    const body = read('screens/nfc/NfcReadBody.tsx');
    expect(body).toMatch(/if \(reading && stage !== 'waiting'\) \{[\s\S]*<NfcReadRing stage=\{stage\} \/>/);
    expect(body).not.toMatch(/NfcReadProgress/);
  });

  it('shows the tick for a moment, felt, before the success panel', () => {
    const step = read('screens/NfcStep.tsx');
    expect(step).toMatch(/setStage\('done'\);[\s\S]*successHaptic\(\);\s*await new Promise\(\(resolve\) => setTimeout\(resolve, CAPTURED_TICK_MS\)\);[\s\S]*setPhase\('done'\);/);
  });
});

// The chip read's success screen, redesigned with the step (2026-12-02).
describe('the chip success screen', () => {
  const panel = read('screens/nfc/NfcSuccessPanel.tsx');
  const card = read('screens/nfc/NfcScannedSummary.tsx');

  it('leads with the chip photo, ringed, and a plain title read as a heading', () => {
    expect(panel).toMatch(/accessibilityLabel=\{t\('nfc\.success\.portrait'\)\}/);
    expect(defaultText('nfc.success.portrait')).toBe("Photo from the document's chip");
    expect(panel).toMatch(/borderColor: `\$\{colors\.success\}66`/);
    expect(panel).toMatch(/accessibilityRole="header"[^>]*>\s*\{t\('nfc\.chipRead'\)\}\s*</);
    expect(defaultText('nfc.chipRead')).toBe('Chip read');
  });

  it('does not repeat the name in the sentence: the card shows it', () => {
    expect(panel).not.toMatch(/secure chip in \$\{name\}/);
  });

  it('says an incomplete read as an alert with an icon and words, and offers a rescan', () => {
    expect(panel).toMatch(/accessibilityRole="alert"/);
    expect(panel).toMatch(/<Icon name="alert"/);
    expect(panel).toMatch(/label=\{t\('nfc\.success\.scanAgain'\)\}/);
    expect(defaultText('nfc.success.scanAgain')).toBe('Scan again');
  });

  it('keeps Continue at the foot of the sheet', () => {
    expect(panel).toMatch(/flex: 1, justifyContent: 'space-between'/);
  });

  it('shows the details as the chip intro\'s grouped card, each row one item', () => {
    expect(card).toMatch(/alignSelf: 'stretch'/);
    expect(card).toMatch(/t\('nfc\.summary\.nameOnChip'\)/);
    expect(defaultText('nfc.summary.nameOnChip')).toBe('Name on the chip');
    expect(card).toMatch(/accessibilityLabel=\{t\('nfc\.summary\.rowAccessibility', \{ label, value \}\)\}/);
    expect(defaultText('nfc.summary.rowAccessibility', { label: 'Name', value: 'ADA' })).toBe('Name, ADA');
    expect(card).toMatch(/backgroundColor: `\$\{colors\.primary\}24`/);
    expect(card).toMatch(/fontVariant: \['tabular-nums'\]/);
    expect(card).not.toMatch(/toUpperCase\(\)/);
    expect(panel).toMatch(/source=\{chip \? 'chip' : 'camera'\}/);
    expect(panel).toMatch(/<StaggerIn delayMs=\{380\} stretch>/);
  });
});

// The chip illustration, kept and animated (2026-12-02): the document and the
// phone come together, the field switches on, and the phone leans in with
// each pulse; still with reduced motion.
describe('the chip illustration', () => {
  const art = read('screens/nfc/NfcScanIllustration.tsx');

  it('keeps the original picture, simplified: no glows, three arcs, a plain phone', () => {
    expect(art).toMatch(/Home indicator/);
    expect(art).not.toMatch(/fillOpacity/);
    expect(art).not.toMatch(/r: 50/);
    expect(art).not.toMatch(/Volume buttons|caption bars where/);
    expect(art).toMatch(/rotation=\{4\}/);
    expect(art).toMatch(/rotation=\{-3\}/);
  });

  it('brings the document and phone together, then leans the phone with the field', () => {
    expect(art).toMatch(/outputRange: \[28, 0\]/);
    expect(art).toMatch(/outputRange: \[-28, 0\]/);
    expect(art).toMatch(/lean\.interpolate\(\{ inputRange: \[0, 1\], outputRange: \[0, 3\] \}\)/);
  });

  it('stands still with reduced motion, and is described to a screen reader', () => {
    expect(art).toMatch(/if \(reduceMotion\) \{\s*arrive\.setValue\(1\);\s*fieldIn\.setValue\(1\);\s*lean\.setValue\(0\);/);
    expect(art).toMatch(/accessibilityLabel=\{t\('nfc\.illustration'\)\}/);
    expect(defaultText('nfc.illustration')).toBe('A phone held close to the chip in your document');
  });
});
