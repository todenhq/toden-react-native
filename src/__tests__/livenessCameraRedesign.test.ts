import { readFileSync } from 'fs';
import { join } from 'path';

// The liveness camera brought in line with the document camera's redesign
// (user, 2026-12-02): the same tick for a step as for a side, and the line
// breathing while the camera is still looking.

const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');

describe('the liveness camera', () => {
  const win = read('screens/liveness/LivenessWindow.tsx');

  it("shows a passed step with the document's tick", () => {
    expect(win).toMatch(/phase === 'challenge_passed' \? \(\s*<CapturedTick/);
    expect(win).toMatch(/phase === 'complete' \? \(\s*<CapturedTick/);
  });

  it('breathes its line only while no face is found, never for reduced motion or a warning', () => {
    expect(win).toContain('if (!searching || warning || reduceMotion) {');
    expect(win).toContain('useNativeDriver: true');
    expect(read('screens/liveness/LivenessLive.tsx')).toContain(
      "searching={phase === 'positioning' && !liveness.faceDetected}",
    );
  });

  it('is felt: a tap for each step, a firmer one for the selfie', () => {
    const step = read('screens/LivenessStep.tsx');
    expect(step).toContain("if (hapticPhase === 'challenge_passed') tapHaptic();");
    expect(step).toContain("else if (hapticPhase === 'complete') successHaptic();");
  });

  // Dark, as the document camera (user, 2026-12-02): a black scrim, the dark
  // glass pills, white lines; the light surround only in a dark room.
  it("looks like the document camera: a black surround, dark glass, white lines", () => {
    const backdrop = read('screens/liveness/Backdrop.tsx');
    expect(backdrop).toContain('const colour = dimRoom ? colors.background : LIVENESS_SCRIM;');
    expect(read('screens/liveness/ImmersiveSurfaces.tsx')).toContain('backgroundColor: IMMERSIVE_GLASS.fill');
    expect(read('screens/liveness/InstructionPill.tsx')).toContain('color={IMMERSIVE_GLASS.text}');
    expect(win).toContain("'rgba(255,255,255,0.35)'");
    expect(read('screens/liveness/ImmersiveFrame.tsx')).toContain("backgroundColor: '#000000'");
  });

  // The document camera's own back and close (user, 2026-12-02).
  it("uses the document camera's back and close buttons", () => {
    const controls = read('components/ImmersiveSheetControls.tsx');
    expect(controls).toContain("import { BackButton, CloseButton } from './viewfinder/ImmersiveControls';");
    expect(controls).toContain('start: SIDE_MARGIN');
    expect(controls).not.toContain('backgroundColor: colors.backgroundSecondary');
  });
});
