import type { NfcReadStage } from '../../emrtd';

/**
 * The read's steps after the chip is found, in order. `waiting` is not one:
 * it is the state before any step starts, shown with the illustration.
 */
export const NFC_RING_STEPS: readonly NfcReadStage[] = [
  'authenticating',
  'readingData',
  'readingSecurity',
  'readingPhoto',
  'readingDetails',
];

/**
 * PURE. How far round the ring a stage is: halfway through its own step, so
 * the ring is visibly moving while the step runs, and full once read.
 */
export function nfcRingProgress(stage: NfcReadStage): number {
  if (stage === 'done') return 1;
  const at = NFC_RING_STEPS.indexOf(stage);
  if (at < 0) return 0;
  return (at + 0.5) / NFC_RING_STEPS.length;
}
