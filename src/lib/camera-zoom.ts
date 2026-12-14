// A combined (virtual) iPhone camera opens at its widest lens: zoom 1 is the
// ultra wide's 0.5x view on a Triple or Dual Wide. Documents want the normal
// wide view, so such a camera starts at its first lens switch-over, where the
// wide lens takes over (about 2.0, shown as 1x), as the Flutter SDK does
// (2026-12-11). A Dual (wide and telephoto) already starts at the wide lens,
// and a single lens has nothing to switch: both keep the default. The values
// are AVFoundation's own zoom factors, the scale the Camera `zoom` prop takes.

/** The device types whose zoom 1 is the ultra wide lens. */
const ULTRA_WIDE_LED = new Set(['triple', 'dual-wide', 'quad']);

/** PURE. The zoom to open `device` at, or undefined to keep the camera's default. */
export function neutralZoom(
  device: { type: string; zoomLensSwitchFactors: readonly number[] } | null | undefined,
): number | undefined {
  if (!device || !ULTRA_WIDE_LED.has(device.type)) return undefined;
  const wide = device.zoomLensSwitchFactors[0];
  return typeof wide === 'number' && wide > 1 ? wide : undefined;
}
