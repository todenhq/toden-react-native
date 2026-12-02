// The document guide's outline, as geometry (components/viewfinder/ImmersiveGuide.tsx).

/** PURE. The length of a rounded rectangle's outline, for the dwell's line. */
export function roundedRectPerimeter(width: number, height: number, radius: number): number {
  return 2 * (width + height) - 8 * radius + 2 * Math.PI * radius;
}

/** PURE. The outline as one path from top centre, clockwise, so the dwell
 *  starts where the eye starts and closes back on itself. */
export function roundedRectPath(x: number, y: number, w: number, h: number, r: number): string {
  const cx = x + w / 2;
  return [
    `M${cx},${y}`,
    `L${x + w - r},${y} Q${x + w},${y} ${x + w},${y + r}`,
    `L${x + w},${y + h - r} Q${x + w},${y + h} ${x + w - r},${y + h}`,
    `L${x + r},${y + h} Q${x},${y + h} ${x},${y + h - r}`,
    `L${x},${y + r} Q${x},${y} ${x + r},${y}`,
    'Z',
  ].join(' ');
}

/** One report of the dwell: how far it was, and when. */
export interface DwellReport {
  progress: number;
  at: number;
}

/**
 * PURE. How to animate the dwell's line after a new report.
 *
 * The dwell fills at a steady rate from the moment the document is held, but it
 * is reported only as often as a frame is read (a few times a second, unevenly),
 * so drawing each report jumped the line forward in steps. Instead the line
 * runs on towards the end at the rate the reports show, and each report
 * corrects it: steady, and never far from the truth. A lost document draws the
 * line back quickly; a taken photo closes it at once.
 */
export function dwellAnimation(
  previous: DwellReport | null,
  next: DwellReport,
): { toValue: number; duration: number } {
  if (next.progress <= 0) return { toValue: 0, duration: 180 };
  if (next.progress >= 1) return { toValue: 1, duration: 140 };
  const rising = previous && previous.progress > 0 && next.progress > previous.progress && next.at > previous.at;
  if (!rising) return { toValue: next.progress, duration: 220 };
  const rate = (next.progress - previous.progress) / (next.at - previous.at);
  const remaining = (1 - next.progress) / rate;
  return { toValue: 1, duration: Math.round(Math.min(Math.max(remaining, 120), 4000)) };
}
