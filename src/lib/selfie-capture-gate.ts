// ---------------------------------------------------------------------------
// The final capture's shutter (the web SDK's `capturing` branch of
// useLiveness, user decision 2026-11-07). Pure.
//
// A frame counts toward the shutter only if it could be the selfie: placed
// in the window, facing the camera, eyes open, close enough for the standard
// frame, the face held still (lib/selfie-pick.ts). Held like that for
// CAPTURE_HOLD_MS and the live still is taken. Short of that, the guidance
// says what to fix: "look straight", "move closer", "hold still". After
// CAPTURE_WAIT_MS the run's best still stands in, rather than holding the
// person on the step. The face gone for FACE_GONE_MS breaks the run: the
// selfie must come from the same live run as the gestures.
//
// The hold is timed, not counted (the detector drops frames while busy, so a
// count meant a different length on every phone), and one stray frame does
// not restart it: the detector's angles jitter, and a face sitting still near
// the frontal band's edge used to lose three frames of credit for every one
// that strayed, so on an iPhone it never held at all (user report
// 2026-11-09). Two in a row do restart it, and the still is only ever taken
// on a frame that qualified.
//
// One addition over web, for the native detectors: when the run held no still
// and no frame has qualified after CAPTURE_GIVE_UP_MS, a placed face is taken
// anyway. A device whose reading sits outside the frontal band must not leave
// the person on the step for ever. The continuity guard still covers that
// frame.
//
// The live still is a photo taken AFTER the frame that fired the shutter, so
// that frame alone does not vouch for it (user report 2026-12-12, on web: a
// person who moved away as the shutter fired got a selfie with half a face).
// Once fired, the gate keeps judging every frame until the photo lands: the
// still is accepted only if every one of them still qualified
// (`stillConfirmed`), and otherwise the capture goes back to the gate
// (`reopen`). That is not a failed attempt, unless it happens
// MAX_SHUTTER_REFUSALS times in a row. "Placed" includes the whole face
// inside the picture (`faceInFrame`).
// ---------------------------------------------------------------------------

import type { LivenessFaceData } from '../liveness/types';
import type { SelfieVerdict } from './selfie-candidates';

/** Qualifying frames for this long take the live still (Flutter's 500ms). */
export const CAPTURE_HOLD_MS = 500;
/** Frames in a row that may stray without restarting the hold. */
export const CAPTURE_STRAY_FRAMES = 1;
/** After this long on the final capture, the run's best still is used. */
export const CAPTURE_WAIT_MS = 3000;
/** With no still from the run and no frame qualifying, a placed face is taken. */
export const CAPTURE_GIVE_UP_MS = 8000;
/** No face for this long on the final capture fails the run (`face_lost`). */
export const FACE_GONE_MS = 1000;
/** Stills in a row refused for a face that moved before the attempt fails. */
export const MAX_SHUTTER_REFUSALS = 3;
/** How near the picture's side edges (a share of its width) the face may come. */
export const FACE_EDGE_MARGIN = 0.02;

/**
 * PURE. The whole width of the face inside the picture, from the detector's
 * centre and width; true when the detector gave no centre (nothing to judge).
 * Symmetric, so the detectors' mirrored spaces (selfie-pick.ts stillFace) agree.
 */
export function faceInFrame(face: Pick<LivenessFaceData, 'faceCenterX' | 'faceSizeRatio'>, margin = FACE_EDGE_MARGIN): boolean {
  if (face.faceCenterX == null) return true;
  const half = face.faceSizeRatio / 2;
  return face.faceCenterX - half >= margin && face.faceCenterX + half <= 1 - margin;
}

/** What to tell the person while the shutter waits. */
export type CaptureGuidance = 'position' | 'lookStraight' | 'moveCloser' | 'holdStill';

export type CaptureDecision =
  | { fire: 'live' | 'best' }
  | { fire: null; guidance: CaptureGuidance | null };

export class SelfieCaptureGate {
  private since = 0;
  /** When the current hold began; 0 for none. */
  private holdSince = 0;
  private strays = 0;
  private fired = false;
  /**
   * What a frame after a live shot must still be for the photo to count: a
   * usable frame (the hold fired) or a placed face (the give-up fired). Null
   * for the run's best still, which was vouched for as it landed.
   */
  private firedOn: 'usable' | 'placed' | null = null;
  /** A frame since the shot failed what it must still be. */
  private strayed = false;
  private refusals = 0;

  /** Leaving the capture (a reset, a restart): the next one starts afresh. */
  reset(): void {
    this.reopenAt(0);
    this.refusals = 0;
  }

  get hasFired(): boolean {
    return this.fired;
  }

  /**
   * The photo of the shot just fired landed: true when every frame since the
   * shot still passed the gate, so the photo shows the face the gate saw.
   */
  stillConfirmed(): boolean {
    return this.fired && !this.strayed;
  }

  /**
   * The photo was refused: `again` opens the shutter for the gate to be passed
   * once more; `give_up` after too many in a row.
   */
  reopen(now: number): 'again' | 'give_up' {
    this.refusals += 1;
    if (this.refusals >= MAX_SHUTTER_REFUSALS) return 'give_up';
    this.reopenAt(now);
    return 'again';
  }

  /** A second face, or none, while a shot is being taken. */
  miss(): void {
    if (this.fired && this.firedOn) this.strayed = true;
  }

  /** One face frame on the final capture. */
  frame(input: { verdict: SelfieVerdict | null; placed: boolean; hasBest: boolean; now: number }): CaptureDecision {
    if (this.fired) {
      this.watch(input);
      return { fire: null, guidance: null };
    }
    if (!this.since) this.since = input.now;
    const waited = input.now - this.since;
    if (input.hasBest && waited > CAPTURE_WAIT_MS) return this.fire('best', null);
    const usable = input.placed && (input.verdict === 'kept' || input.verdict === 'worse');
    if (usable) {
      this.strays = 0;
      if (!this.holdSince) this.holdSince = input.now;
      if (input.now - this.holdSince >= CAPTURE_HOLD_MS) return this.fire('live', 'usable');
      return { fire: null, guidance: null };
    }
    if (input.placed && !input.hasBest && waited > CAPTURE_GIVE_UP_MS) return this.fire('live', 'placed');
    // One stray frame inside a hold: the hold stands, and the guidance too.
    if (this.holdSince && this.strays < CAPTURE_STRAY_FRAMES) {
      this.strays += 1;
      return { fire: null, guidance: null };
    }
    this.holdSince = 0;
    this.strays = 0;
    const guidance: CaptureGuidance = !input.placed
      ? 'position'
      : input.verdict === 'turned'
        ? 'lookStraight'
        : input.verdict === 'far'
          ? 'moveCloser'
          : 'holdStill';
    return { fire: null, guidance };
  }

  /** A frame with no face. True when the run is broken (`face_lost`). */
  noFace(lastSeen: number | null, now: number): boolean {
    if (this.fired) {
      this.miss();
      return false;
    }
    if (!this.since) {
      this.since = now;
      return false;
    }
    return now - Math.max(lastSeen ?? 0, this.since) > FACE_GONE_MS;
  }

  private fire(fire: 'live' | 'best', on: 'usable' | 'placed' | null): CaptureDecision {
    this.fired = true;
    this.firedOn = on;
    this.strayed = false;
    this.strays = 0;
    return { fire };
  }

  /**
   * A frame while the photo is being taken. Out of place is a miss at once;
   * a face that is placed but reads turned, blinking or moving is forgiven
   * once, as the hold forgives it, and twice in a row is a miss.
   */
  private watch(input: { verdict: SelfieVerdict | null; placed: boolean }): void {
    if (!this.firedOn) return;
    if (!input.placed) {
      this.strayed = true;
      return;
    }
    if (this.firedOn === 'placed' || input.verdict === 'kept' || input.verdict === 'worse') {
      this.strays = 0;
      return;
    }
    this.strays += 1;
    if (this.strays > CAPTURE_STRAY_FRAMES) this.strayed = true;
  }

  private reopenAt(now: number): void {
    this.since = now;
    this.holdSince = 0;
    this.strays = 0;
    this.fired = false;
    this.firedOn = null;
    this.strayed = false;
  }
}
