import { SELFIE_STEADY_MS } from '../lib/selfie-pick';
import { SelfieCandidates } from '../lib/selfie-candidates';
import {
  CAPTURE_HOLD_MS,
  CAPTURE_WAIT_MS,
  MAX_SHUTTER_REFUSALS,
  SelfieCaptureGate,
  faceInFrame,
} from '../lib/selfie-capture-gate';
import { captureGuidanceText, facePlaced } from '../liveness/captureGuidance';
import { defaultText } from '../i18n/translate';
import type { LivenessFaceData } from '../liveness/types';

// The selfie only from a frame that passed the gate (user report 2026-12-12,
// on web: a person moved away as the shutter fired and the selfie showed
// half a face). The native detectors give JS angles, not pixels, so the photo
// is taken after the frame that fired: it counts only if every frame while it
// was taken still passed. Synthetic detector readings, no real faces.

const face = (over: Partial<LivenessFaceData> = {}): LivenessFaceData => ({
  headEulerAngleX: 0,
  headEulerAngleY: 0,
  headEulerAngleZ: 0,
  smilingProbability: 0,
  leftEyeOpenProbability: 0.9,
  rightEyeOpenProbability: 0.9,
  faceSizeRatio: 0.4,
  faceCount: 1,
  brightness: 120,
  faceCenterX: 0.5,
  faceCenterY: 0.5,
  ...over,
});

/** Placed by size, but cut off at the picture's left edge. */
const leaving = face({ faceCenterX: 0.15 });

/** A gate whose hold has just fired a live photo. */
function fired(): SelfieCaptureGate {
  const gate = new SelfieCaptureGate();
  for (let t = 0; t <= CAPTURE_HOLD_MS; t += 60) {
    const decision = gate.frame({ verdict: 'worse', placed: true, hasBest: false, now: 1 + t });
    if (decision.fire) return gate;
  }
  expect(gate.frame({ verdict: 'worse', placed: true, hasBest: false, now: 2 + CAPTURE_HOLD_MS }).fire).toBe('live');
  return gate;
}

describe('the whole face in the picture', () => {
  it('passes a face in the middle and refuses one cut off at a side', () => {
    expect(faceInFrame(face())).toBe(true);
    expect(faceInFrame(leaving)).toBe(false);
    expect(faceInFrame(face({ faceCenterX: 0.85 }))).toBe(false);
  });

  it('cannot judge a detector that gives no centre, and does not refuse it', () => {
    expect(faceInFrame(face({ faceCenterX: undefined }))).toBe(true);
  });

  it('is part of being placed, and asks for the circle again', () => {
    expect(facePlaced(face(), null)).toBe(true);
    expect(facePlaced(leaving, null)).toBe(false);
    expect(captureGuidanceText('position', leaving, null, defaultText)).toBe(defaultText('presence.position.placeFace'));
  });
});

describe('the live photo after the shutter', () => {
  it('is accepted as before when the face stays in the gate', () => {
    const gate = fired();
    gate.frame({ verdict: 'worse', placed: true, hasBest: false, now: 700 });
    gate.frame({ verdict: 'kept', placed: true, hasBest: false, now: 760 });
    expect(gate.stillConfirmed()).toBe(true);
  });

  it('is refused when the face leaves while it is taken, and the gate opens again', () => {
    const gate = fired();
    gate.frame({ verdict: 'worse', placed: facePlaced(leaving, null), hasBest: false, now: 700 });
    expect(gate.stillConfirmed()).toBe(false);
    expect(gate.reopen(800)).toBe('again');
    expect(gate.hasFired).toBe(false);
    // The face has to earn a full hold again; then the next photo counts.
    expect(gate.frame({ verdict: 'worse', placed: true, hasBest: false, now: 900 }).fire).toBeNull();
    expect(gate.frame({ verdict: 'worse', placed: true, hasBest: false, now: 900 + CAPTURE_HOLD_MS }).fire).toBe('live');
    gate.frame({ verdict: 'worse', placed: true, hasBest: false, now: 1500 });
    expect(gate.stillConfirmed()).toBe(true);
  });

  it('is refused when the face goes, or a second face comes, while it is taken', () => {
    const gone = fired();
    expect(gone.noFace(600, 700)).toBe(false);
    expect(gone.stillConfirmed()).toBe(false);

    const crowded = fired();
    crowded.miss();
    expect(crowded.stillConfirmed()).toBe(false);
  });

  it('forgives one jittery reading of a placed face, not two in a row', () => {
    const once = fired();
    once.frame({ verdict: 'eyes', placed: true, hasBest: false, now: 700 });
    once.frame({ verdict: 'worse', placed: true, hasBest: false, now: 760 });
    expect(once.stillConfirmed()).toBe(true);

    const twice = fired();
    twice.frame({ verdict: 'turned', placed: true, hasBest: false, now: 700 });
    twice.frame({ verdict: 'turned', placed: true, hasBest: false, now: 760 });
    expect(twice.stillConfirmed()).toBe(false);
  });

  it('fails the attempt only when it keeps happening', () => {
    const gate = fired();
    for (let i = 1; i < MAX_SHUTTER_REFUSALS; i++) {
      gate.miss();
      expect(gate.reopen(1000 * i)).toBe('again');
      for (let t = 0; t <= CAPTURE_HOLD_MS + 60 && !gate.hasFired; t += 60) {
        gate.frame({ verdict: 'worse', placed: true, hasBest: false, now: 1000 * i + 1 + t });
      }
      expect(gate.hasFired).toBe(true);
    }
    gate.miss();
    expect(gate.reopen(9000)).toBe('give_up');
  });

  it("takes the run's best still as it stands: it was vouched for as it landed", () => {
    const gate = new SelfieCaptureGate();
    gate.frame({ verdict: 'turned', placed: true, hasBest: true, now: 1 });
    expect(gate.frame({ verdict: 'turned', placed: false, hasBest: true, now: CAPTURE_WAIT_MS + 2 }).fire).toBe('best');
    gate.frame({ verdict: 'worse', placed: false, hasBest: true, now: CAPTURE_WAIT_MS + 60 });
    expect(gate.stillConfirmed()).toBe(true);
  });
});

describe('a still taken during the gestures', () => {
  const settled = (): SelfieCandidates => {
    const c = new SelfieCandidates();
    for (let t = 0; t <= SELFIE_STEADY_MS; t += 60) c.observe(face(), t);
    return c;
  };

  it('is kept when every frame while it was taken passed the gate', () => {
    const c = settled();
    const r = c.consider(face());
    const shot = c.shoot(r.verdict, r.score, 0)!;
    c.note(true);
    c.consider(face());
    expect(c.land(shot, 'file://a.jpg', null)).toBe(true);
    expect(c.best?.uri).toBe('file://a.jpg');
  });

  it('is dropped when the face left the gate while it was taken, even if it is back when it lands', () => {
    const c = settled();
    const r = c.consider(face());
    const shot = c.shoot(r.verdict, r.score, 0)!;
    c.note(facePlaced(leaving, null));
    c.consider(face());
    c.note(true);
    expect(c.land(shot, 'file://a.jpg', null)).toBe(false);
    expect(c.best).toBeNull();
  });
});
