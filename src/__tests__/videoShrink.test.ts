import { readFileSync } from 'fs';
import { join } from 'path';

import {
  MAX_VIDEO_BYTES,
  MIN_VIDEO_BYTES,
  VIDEO_SHRINK_BUDGET_MS,
  VIDEO_TARGET_BYTES,
  VIDEO_TRANSCODE_STEPS,
} from '../config/captureSettings';
import { serialQueue, shrinkVideo, type VideoShrinkLimits, type VideoTranscodeStep } from '../lib/videoShrink';

// A recorded clip reaches Core whenever something that fits its upload limit
// can be made of it. Core sends a passed verification to review when a scanned
// side has no recording, so every clip dropped here costs an honest applicant
// a manual review.

const MB = 1024 * 1024;

const limits: VideoShrinkLimits = {
  targetBytes: 5 * MB,
  maxBytes: 25 * MB,
  minBytes: 10_000,
  steps: [
    { maxSize: 640, bitrate: 600_000, stripAudio: false },
    { maxSize: 480, bitrate: 400_000, stripAudio: false },
    { maxSize: 360, bitrate: 250_000, stripAudio: true },
  ],
  budgetMs: 45_000,
};

/** What each step gives: a size in bytes, 'fail' to reject, or 'slow' to take 30 s and then reject. */
type StepResult = number | 'fail' | 'slow';

function fakeDeps(originalBytes: number | null, results: StepResult[]) {
  const sizes = new Map<string, number>();
  if (originalBytes !== null) sizes.set('file:///raw.mp4', originalBytes);
  const tried: VideoTranscodeStep[] = [];
  const timeouts: number[] = [];
  const discarded: string[] = [];
  let clock = 0;
  const deps = {
    sizeOf: (uri: string) => sizes.get(uri) ?? null,
    transcode: async (_uri: string, step: VideoTranscodeStep, timeoutMs: number) => {
      const result = results[tried.length];
      tried.push(step);
      timeouts.push(timeoutMs);
      if (result === undefined || result === 'fail') throw new Error('transcode failed');
      if (result === 'slow') {
        clock += 30_000;
        throw new Error('transcode timed out');
      }
      const out = `file:///out-${tried.length}.mp4`;
      sizes.set(out, result);
      return out;
    },
    discard: (uri: string) => {
      discarded.push(uri);
    },
    now: () => clock,
  };
  return { deps, tried, timeouts, discarded };
}

describe('shrinkVideo', () => {
  it('sends a clip already under the target as it is, without a transcode', async () => {
    const { deps, tried } = fakeDeps(2 * MB, []);
    await expect(shrinkVideo('file:///raw.mp4', deps, limits)).resolves.toEqual({
      uri: 'file:///raw.mp4',
      bytes: 2 * MB,
      transcoded: false,
    });
    expect(tried).toHaveLength(0);
  });

  it('sends the first transcode under the target', async () => {
    const { deps, tried } = fakeDeps(35 * MB, [3 * MB]);
    await expect(shrinkVideo('file:///raw.mp4', deps, limits)).resolves.toMatchObject({ uri: 'file:///out-1.mp4', transcoded: true });
    expect(tried).toEqual([limits.steps[0]]);
  });

  it('tries a smaller step when a transcode succeeds but is still over the target', async () => {
    // The case that was dropped: the first transcode came back at 6 MB, was
    // sent, and refused by the 5 MB check with no smaller try.
    const { deps, tried, discarded } = fakeDeps(35 * MB, [6 * MB, 3 * MB]);
    await expect(shrinkVideo('file:///raw.mp4', deps, limits)).resolves.toMatchObject({ uri: 'file:///out-2.mp4', bytes: 3 * MB });
    expect(tried).toEqual([limits.steps[0], limits.steps[1]]);
    expect(discarded).toEqual(['file:///out-1.mp4']);
  });

  it('goes on past a step that fails or gives an empty file', async () => {
    const { deps, discarded } = fakeDeps(35 * MB, ['fail', 0, 2 * MB]);
    await expect(shrinkVideo('file:///raw.mp4', deps, limits)).resolves.toMatchObject({ uri: 'file:///out-3.mp4', bytes: 2 * MB });
    expect(discarded).toEqual(['file:///out-2.mp4']);
  });

  it('leaves the sound out only on the last step', () => {
    expect(VIDEO_TRANSCODE_STEPS.map((s) => s.stripAudio)).toEqual([false, false, true]);
  });

  it('sends the smallest transcode that fits Core when none reached the target', async () => {
    const { deps, discarded } = fakeDeps(35 * MB, [9 * MB, 7 * MB, 8 * MB]);
    await expect(shrinkVideo('file:///raw.mp4', deps, limits)).resolves.toMatchObject({ uri: 'file:///out-2.mp4', bytes: 7 * MB });
    expect(discarded.sort()).toEqual(['file:///out-1.mp4', 'file:///out-3.mp4']);
  });

  it('sends the original when every transcode failed and it fits Core', async () => {
    const { deps } = fakeDeps(12 * MB, ['fail', 'fail', 'fail']);
    await expect(shrinkVideo('file:///raw.mp4', deps, limits)).resolves.toEqual({
      uri: 'file:///raw.mp4',
      bytes: 12 * MB,
      transcoded: false,
    });
  });

  it('prefers the original to a larger transcode', async () => {
    const { deps, discarded } = fakeDeps(8 * MB, [9 * MB, 'fail', 'fail']);
    await expect(shrinkVideo('file:///raw.mp4', deps, limits)).resolves.toMatchObject({ uri: 'file:///raw.mp4' });
    expect(discarded).toEqual(['file:///out-1.mp4']);
  });

  it('drops a clip only when nothing fits Core', async () => {
    const { deps, discarded } = fakeDeps(35 * MB, [30 * MB, 'fail', 'fail']);
    await expect(shrinkVideo('file:///raw.mp4', deps, limits)).resolves.toBeNull();
    expect(discarded).toEqual(['file:///out-1.mp4']);
  });

  it('never sends an empty recording', async () => {
    const { deps, tried } = fakeDeps(0, [2 * MB]);
    await expect(shrinkVideo('file:///raw.mp4', deps, limits)).resolves.toBeNull();
    expect(tried).toHaveLength(0);
  });

  it('still transcodes a recording whose size cannot be read', async () => {
    const { deps } = fakeDeps(null, [2 * MB]);
    await expect(shrinkVideo('file:///raw.mp4', deps, limits)).resolves.toMatchObject({ uri: 'file:///out-1.mp4' });
  });

  it('gives each step only what is left of the budget, and stops when it is spent', async () => {
    const { deps, tried, timeouts } = fakeDeps(35 * MB, ['slow', 'slow', 2 * MB]);
    await expect(shrinkVideo('file:///raw.mp4', deps, limits)).resolves.toBeNull();
    expect(tried).toHaveLength(2);
    expect(timeouts).toEqual([45_000, 15_000]);
  });
});

describe('serialQueue', () => {
  it('runs one task at a time, in order, and goes on after a failure', async () => {
    const run = serialQueue();
    const log: string[] = [];
    let release: () => void = () => undefined;
    const first = run(async () => {
      log.push('first start');
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      log.push('first end');
      throw new Error('first failed');
    });
    const second = run(async () => {
      log.push('second');
      return 2;
    });
    await Promise.resolve();
    expect(log).toEqual(['first start']);
    release();
    await expect(first).rejects.toThrow('first failed');
    await expect(second).resolves.toBe(2);
    expect(log).toEqual(['first start', 'first end', 'second']);
  });
});

describe('video size settings', () => {
  it("never sends more than Core's upload takes, and aims for 5 MB", () => {
    expect(MAX_VIDEO_BYTES).toBe(25 * MB); // kyc-core routes/sdk/upload.ts MAX_UPLOAD_BYTES
    expect(VIDEO_TARGET_BYTES).toBe(5 * MB);
    expect(MIN_VIDEO_BYTES).toBe(10_000); // kyc-core liveness-capture MIN_RECORDING_BYTES
    expect(VIDEO_SHRINK_BUDGET_MS).toBeGreaterThan(0);
  });

  it('each step is smaller than the one before', () => {
    VIDEO_TRANSCODE_STEPS.slice(1).forEach((step, i) => {
      const before = VIDEO_TRANSCODE_STEPS[i]!;
      expect(step.maxSize).toBeLessThan(before.maxSize);
      expect(step.bitrate).toBeLessThan(before.bitrate);
    });
  });

  it('the document and liveness uploads use the shrunk clip and the real ceiling', () => {
    const doc = readFileSync(join(__dirname, '../screens/DocumentCaptureStep.tsx'), 'utf8');
    const selfie = readFileSync(join(__dirname, '../screens/liveness/useSelfieUpload.ts'), 'utf8');
    for (const src of [doc, selfie]) {
      expect(src).toContain('await compressVideo(videoPath)');
      expect(src).toContain('maxBytes: MAX_VIDEO_BYTES');
    }
  });
});
