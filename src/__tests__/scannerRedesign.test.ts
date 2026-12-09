// The document scanner, redesigned (2026-12-02): "mature, simpler,
// accessible". One calm frame told by shape and motion, never by colour alone;
// the dwell drawn round the frame; one pill for the document and its side; the
// camera's own white shutter.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { defaultText } from '../i18n/translate';

import { dwellAnimation, roundedRectPath, roundedRectPerimeter } from '../components/viewfinder/guideOutline';

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');
const guide = read('components/viewfinder/ImmersiveGuide.tsx');
const bar = read('components/viewfinder/ImmersiveBottomBar.tsx');
const controls = read('components/viewfinder/ImmersiveControls.tsx');
const overlay = read('components/viewfinder/ImmersiveOverlay.tsx');

describe('the frame', () => {
  it('never turns green or amber: its states are shape and motion', () => {
    expect(guide).not.toMatch(/colors\.success|colors\.warning/);
    expect(guide).not.toMatch(/sweep/);
  });

  it('draws the dwell as a line round the frame, from top centre', () => {
    expect(roundedRectPerimeter(100, 60, 0)).toBe(320);
    expect(roundedRectPerimeter(100, 60, 10)).toBeCloseTo(320 - 80 + 20 * Math.PI);
    expect(roundedRectPath(0, 0, 100, 60, 10).startsWith('M50,0')).toBe(true);
    expect(overlay).toMatch(/progress=\{p\.progress\}/);
    expect(overlay).toMatch(/showProgress=\{false\}/);
  });

  it('breathes only while searching, and not at all with reduced motion', () => {
    expect(guide).toMatch(/if \(!searching \|\| reduceMotion\)/);
  });

  it('taps as the document is held and as it is taken', () => {
    expect(guide).toMatch(/framing === 'holding'[\s\S]*tapHaptic\(\)/);
    expect(guide).toMatch(/framing === 'ready'[\s\S]*successHaptic\(\)/);
  });
});

describe('the instruction', () => {
  it('shows an icon only where it adds meaning, the warning amber with words that say why', () => {
    expect(bar).toMatch(/neutral: null,\s*action: null,/);
    expect(bar).toMatch(/tone === 'warning' \? colors\.warning : IMMERSIVE_GLASS\.text/);
  });
});

describe('the top bar', () => {
  it('says the document and its side in one pill, read as one heading', () => {
    expect(controls).not.toMatch(/function SideBadge/);
    expect(controls).toMatch(/accessibilityRole="header"/);
    expect(controls).toMatch(/`· \$\{sideWord\}`/);
  });
});

describe('the shutter', () => {
  it('is a solid white disc when it can fire and hollow glass while held back, with its reason in the label', () => {
    expect(bar).toMatch(/const solid = busy \|\| ready;/);
    expect(bar).toMatch(/backgroundColor: solid \? '#FFFFFF' : IMMERSIVE_GLASS\.fill/);
    expect(bar).toMatch(
      /accessibilityLabel=\{blockedHint \? t\('uploadDocument\.camera\.captureBlocked', \{ hint: blockedHint \}\) : t\('uploadDocument\.camera\.capture'\)\}/,
    );
    expect(defaultText('uploadDocument.camera.captureBlocked', { hint: 'Hold still' })).toBe('Capture photo. Hold still');
    expect(defaultText('uploadDocument.camera.capture')).toBe('Capture photo');
  });
});

// The line glides between the gate's reports instead of jumping at each one
// (2026-12-02: "can the animation be smoother?").
describe('the dwell line between reports', () => {
  it('runs on to the end at the rate the reports show', () => {
    // 0.2 to 0.4 in 300 ms: the remaining 0.6 takes 900 ms.
    expect(dwellAnimation({ progress: 0.2, at: 1000 }, { progress: 0.4, at: 1300 })).toEqual({ toValue: 1, duration: 900 });
  });

  it('eases to the first report, before there is a rate to go by', () => {
    expect(dwellAnimation(null, { progress: 0.15, at: 1000 })).toEqual({ toValue: 0.15, duration: 220 });
  });

  it('closes at once on capture, and draws back quickly when the document is lost', () => {
    expect(dwellAnimation({ progress: 0.8, at: 1000 }, { progress: 1, at: 1100 })).toEqual({ toValue: 1, duration: 140 });
    expect(dwellAnimation({ progress: 0.6, at: 1000 }, { progress: 0, at: 1100 })).toEqual({ toValue: 0, duration: 180 });
  });

  it('keeps a sane pace when reports are odd', () => {
    expect(dwellAnimation({ progress: 0.5, at: 1000 }, { progress: 0.5001, at: 3000 }).duration).toBe(4000);
    expect(dwellAnimation({ progress: 0.1, at: 1000 }, { progress: 0.99, at: 1001 }).duration).toBe(120);
  });

  it('is what the frame draws, from a JS-driven value', () => {
    expect(guide).toMatch(/dwellAnimation\(lastReport\.current, report\)/);
    expect(guide).toMatch(/AnimatedPath/);
  });
});

// A side taken shows a tick in the frame, as the liveness step does after each
// step (2026-12-02), before the flow moves on.
describe('the captured tick', () => {
  const tick = read('components/viewfinder/CapturedTick.tsx');
  const viewfinder = read('components/CameraViewfinder.tsx');

  it('is the liveness tick, popping in, fading in with reduced motion', () => {
    expect(tick).toMatch(/backgroundColor: `\$\{colors\.success\}33`/);
    expect(tick).toMatch(/M5 13l4 4L19 7/);
    expect(tick).toMatch(/reduceMotion\s*\? Animated\.timing/);
  });

  it('holds the hand-over for a moment, says which side was taken, and is felt', () => {
    expect(viewfinder).toMatch(
      /setCaptured\(true\);\s*AccessibilityInfo\.announceForAccessibility\(\s*side === 'back' \? t\('uploadDocument\.camera\.backCaptured'\) : t\('uploadDocument\.camera\.frontCaptured'\),\s*\);\s*await new Promise\(\(resolve\) => setTimeout\(resolve, CAPTURED_TICK_MS\)\);/,
    );
    expect(defaultText('uploadDocument.camera.backCaptured')).toBe('Back captured');
    expect(defaultText('uploadDocument.camera.frontCaptured')).toBe('Front captured');
    expect(viewfinder).toMatch(/if \(!mountedRef\.current\) return;/);
    expect(guide).toMatch(/if \(captured\) successHaptic\(\);/);
  });

  it('holds auto-capture and the shutter while it shows', () => {
    expect(viewfinder).toMatch(/!turning && !captured && !!country/);
    expect(viewfinder).toMatch(/busy=\{busy \|\| holdingShutter \|\| captured\}/);
  });
});

// The selfie ends as a document side does: the shutter, then the tick in the
// face window, in place of a pass of light (2026-12-02).
describe('the selfie, once taken', () => {
  const window = read('screens/liveness/LivenessWindow.tsx');

  it('shows the tick in the face window, and no pass of light', () => {
    expect(window).toMatch(/phase === 'complete' \? \(\s*<CapturedTick x=\{0\} y=\{0\} width=\{window\.width\} height=\{window\.height\} radius=\{window\.width \/ 2\} \/>/);
    expect(window).not.toMatch(/ScanSweep/);
  });

  it('takes no longer than the pass did, and says the selfie is taken', () => {
    expect(window).toMatch(/SCAN_HOLD_MS = 150 \+ CAPTURED_TICK_MS \+ 100/);
    expect(window).toMatch(/announceForAccessibility\(t\('presence\.complete\.announce'\)\)/);
    expect(defaultText('presence.complete.announce')).toBe('Selfie taken');
  });
});

// A second look at the scanner (2026-12-02): the sample washed the window
// milky, a passport was labelled "Front", and a held shutter was a grey blob.
describe('the scanner, second pass', () => {
  const ghost = read('components/viewfinder/DocumentGhost.tsx');

  it('draws the sample lighter and for less time, so the document behind it shows', () => {
    expect(ghost).toMatch(/const SPECIMEN_OPACITY = 0\.38;/);
    expect(ghost).toMatch(/const SPECIMEN_MS = 3500;/);
  });

  it('names the side only for a document with a back', () => {
    expect(overlay).toMatch(/side=\{p\.twoSided === false \? undefined : p\.side\}/);
    expect(read('screens/document/CameraPhase.tsx')).toMatch(/twoSided=\{p\.twoSided\}/);
    expect(read('screens/DocumentCaptureStep.tsx')).toMatch(/twoSided=\{isTwoSided\}/);
  });
});
