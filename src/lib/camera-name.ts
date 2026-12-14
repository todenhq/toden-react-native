// The readable name of the camera a capture came from, as it is sent to the
// server: on each camera upload (`camera`) and as the face camera on
// `integrity.camera.label` / `.expected` (lib/capture-cameras.ts). The words
// for a phone camera come from lib/camera-choice.ts (cameraWireName).
//
// A camera's system name can name a person: an iPhone used as a webcam shows up as
// "Alex Jordan's iPhone Camera", and some browsers add the USB ids in brackets
// ("FaceTime HD Camera (05ac:8514)"). Neither ever leaves the device:
//   - an Apple phone or tablet reads as "iPhone Camera" / "iPad Camera" (with
//     "Desk View" kept), whatever the language its owner's device name is in;
//   - anything up to a possessive ("<anything>'s ", "<anything>’s ",
//     "<anything>' ") is dropped, which is where an owner's name sits;
//   - every bracketed part is dropped: device ids, serials, "(Built-in)".
// An iPhone's own cameras keep iOS's names ("Back Triple Camera"), which these
// rules leave as they are; an Android phone's are named in fixed words; an
// external camera's system name can hit them. The server applies the same rule
// again. Mirrors the web SDK's lib/camera-name.ts and Flutter's
// config/camera_name.dart; all three replay sdk-flutter/test/camera_name_vectors.json.

/** The longest camera name kept; a longer one is cut. */
export const CAMERA_NAME_MAX_LENGTH = 64;

const BRACKETED = /\([^()]*\)|\[[^[\]]*\]|\{[^{}]*\}|<[^<>]*>/g;
const POSSESSIVE_OWNER = /^.*['’`ʼ]s?(?:\s+|$)/u;
const CONTROL = new RegExp('[\\u0000-\\u001f\\u007f-\\u009f\\u200b-\\u200f\\u2028-\\u202e\\u2066-\\u2069]', 'g');
const EDGE_PUNCTUATION = /^[\s\-–:,.;/|_]+|[\s\-–:,.;/|_]+$/g;

/** An Apple phone or tablet used as a camera, by its fixed name: its owner names the device itself. */
function appleDeviceCamera(label: string): string | null {
  const device = /\biphone\b/i.test(label) ? 'iPhone' : /\bipad\b/i.test(label) ? 'iPad' : null;
  if (!device) return null;
  return /desk\s*view/i.test(label) ? `${device} Desk View Camera` : `${device} Camera`;
}

/** Drops every bracketed part, nested ones included, and an unclosed one with what follows it. */
function withoutBrackets(label: string): string {
  let current = label;
  for (let previous = ''; previous !== current; ) {
    previous = current;
    current = current.replace(BRACKETED, ' ');
  }
  return current.replace(/[([{<].*$/, ' ');
}

/**
 * PURE. A camera's name fit to send, or null when nothing is left (not a
 * string, empty, or only an id). Never throws.
 */
export function normaliseCameraName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.replace(CONTROL, ' ').normalize('NFC');
  const apple = appleDeviceCamera(clean);
  if (apple) return apple;
  const named = withoutBrackets(clean).replace(POSSESSIVE_OWNER, '').replace(/\s+/g, ' ').replace(EDGE_PUNCTUATION, '');
  if (!named) return null;
  return [...named].slice(0, CAMERA_NAME_MAX_LENGTH).join('').trim() || null;
}
