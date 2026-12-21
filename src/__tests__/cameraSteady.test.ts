import { holdCameraSteady, type SteadyController } from '../liveness/cameraSteady';

// Holding the camera still for the flash (2026-12-21): an iPhone sometimes
// never answered the lock, and the flash, which waited for it, never started.

/** A camera whose locks answer as told: `ok`, `refuse`, or `never`. */
function camera(answer: 'ok' | 'refuse' | 'never', late?: { resolve?: () => void }) {
  const resets = { count: 0 };
  const lock = (): Promise<void> => {
    if (answer === 'ok') return Promise.resolve();
    if (answer === 'refuse') return Promise.reject(new Error('refused'));
    return new Promise<void>((resolve) => {
      if (late) late.resolve = resolve;
    });
  };
  const controller: SteadyController = {
    device: { supportsExposureLocking: true, supportsWhiteBalanceLocking: false },
    lockCurrentExposure: lock,
    lockCurrentWhiteBalance: lock,
    resetFocus: async () => {
      resets.count += 1;
    },
  };
  return { controller, resets };
}

/** Lets pending promise callbacks run. */
const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('holding the camera steady for the flash', () => {
  it('holds and hands back when the camera answers', async () => {
    const { controller, resets } = camera('ok');
    const release = await holdCameraSteady(controller, 50);
    release();
    await flush();
    expect(resets.count).toBe(1);
  });

  it('carries on with nothing to hand back when the camera refuses', async () => {
    const { controller, resets } = camera('refuse');
    const release = await holdCameraSteady(controller, 50);
    release();
    await flush();
    expect(resets.count).toBe(0);
  });

  it('never waits past its limit for a camera that does not answer, so the flash still starts', async () => {
    const { controller } = camera('never');
    const started = Date.now();
    await holdCameraSteady(controller, 50);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('hands back a lock that lands after the flash has gone ahead, once both have happened', async () => {
    const late: { resolve?: () => void } = {};
    const { controller, resets } = camera('never', late);
    const release = await holdCameraSteady(controller, 20);
    release();
    await flush();
    expect(resets.count).toBe(0);
    late.resolve?.();
    await flush();
    expect(resets.count).toBe(1);
  });

  it('hands back a late lock when the flash ends after it lands', async () => {
    const late: { resolve?: () => void } = {};
    const { controller, resets } = camera('never', late);
    const release = await holdCameraSteady(controller, 20);
    late.resolve?.();
    await flush();
    expect(resets.count).toBe(0);
    release();
    expect(resets.count).toBe(1);
  });

  it('does nothing without a camera', async () => {
    expect(typeof (await holdCameraSteady(null))).toBe('function');
  });
});
