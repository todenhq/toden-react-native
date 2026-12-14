import { readFileSync } from 'fs';
import { join } from 'path';

import { HOLD_STILL_AFTER_MS, runShutter, shutterLineKey, type ShutterTimers } from '../components/viewfinder/shutterRun';
import { PHOTO_SAVE_COPY, pendingFor, photoSaving, savePhoto, type PhotoSaveStatus } from '../lib/photoSave';
import { CAPTURE_FIXED_TEXTS } from '../i18n/fixed/capture';

// The moment after the photo camera's shutter (user, 2026-12-12: testers were
// left holding the document for 1-3 s, unsure whether to keep still). The
// press is answered at once, the photo goes back as soon as its file exists,
// and the shrink and the upload run behind the step's preview.

const SRC = join(__dirname, '..');
const code = (rel: string) =>
  readFileSync(join(SRC, rel), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

/** A promise and its resolvers, so a test decides when the work finishes. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Timers the test fires by hand. */
function manualTimers(): ShutterTimers & { fire: () => void } {
  let pending: (() => void) | null = null;
  return {
    set: (run) => {
      pending = run;
      return 1;
    },
    clear: () => {
      pending = null;
    },
    fire: () => pending?.(),
  };
}

const flush = () => new Promise((r) => setImmediate(r));

describe('the shutter answers at once', () => {
  it('says "Got it" when the sensor reports, before the file exists', async () => {
    const file = deferred<{ filePath: string }>();
    let sensorDone: () => void = () => undefined;
    const events: string[] = [];
    const timers = manualTimers();
    const run = runShutter(
      (done) => {
        sensorDone = done;
        return file.promise;
      },
      {
        holdStill: () => events.push('holdStill'),
        taken: () => events.push('taken'),
        photo: () => events.push('photo'),
        failed: () => events.push('failed'),
      },
      { timers },
    );
    sensorDone();
    expect(events).toEqual(['taken']);
    // The hold-still timer was cleared: it never shows after "Got it".
    timers.fire();
    expect(events).toEqual(['taken']);
    file.resolve({ filePath: '/tmp/CAP_1.jpg' });
    await run;
    expect(events).toEqual(['taken', 'photo']);
  });

  it('asks to hold still only when the sensor is slow, then says "Got it" with the file', async () => {
    const file = deferred<{ filePath: string }>();
    const events: string[] = [];
    const timers = manualTimers();
    const photos: unknown[] = [];
    const run = runShutter(() => file.promise, {
      holdStill: () => events.push('holdStill'),
      taken: () => events.push('taken'),
      photo: (p) => {
        events.push('photo');
        photos.push(p);
      },
      failed: () => events.push('failed'),
    }, { timers, sizeOf: () => 1234 });
    timers.fire();
    expect(events).toEqual(['holdStill']);
    file.resolve({ filePath: '/tmp/CAP_2.jpg' });
    await run;
    expect(events).toEqual(['holdStill', 'taken', 'photo']);
    expect(photos[0]).toEqual({ uri: 'file:///tmp/CAP_2.jpg', mimeType: 'image/jpeg', fileSize: 1234, fileName: 'CAP_2.jpg' });
    expect(HOLD_STILL_AFTER_MS).toBeLessThanOrEqual(150);
  });

  it('clears everything when the capture fails, so the shutter works again', async () => {
    const events: string[] = [];
    const timers = manualTimers();
    const ok = await runShutter(() => Promise.reject(new Error('busy')), {
      holdStill: () => events.push('holdStill'),
      taken: () => events.push('taken'),
      photo: () => events.push('photo'),
      failed: () => events.push('failed'),
    }, { timers });
    timers.fire();
    expect(ok).toBe(false);
    expect(events).toEqual(['failed']);
  });

  it('reads the lines from keys that exist', () => {
    expect(shutterLineKey('taken')).toBe('uploadDocument.photo.taken');
    expect(shutterLineKey('holdStill')).toBe('uploadDocument.hint.holdStill');
    for (const key of [shutterLineKey('taken'), shutterLineKey('holdStill'), PHOTO_SAVE_COPY.saving, PHOTO_SAVE_COPY.retry]) {
      expect(CAPTURE_FIXED_TEXTS[key]).toBeTruthy();
    }
    expect(CAPTURE_FIXED_TEXTS['uploadDocument.photo.taken']).toBe('Got it. You can put the document down.');
    expect(CAPTURE_FIXED_TEXTS['uploadDocument.photo.saving']).toBe('Saving…');
  });

  it('plays the haptic, the flash (a fade with reduced motion) and the dim in the press, before the capture', () => {
    const src = code('components/viewfinder/PhotoViewfinder.tsx');
    const press = src.slice(src.indexOf('const capture = useCallback'));
    const haptic = press.indexOf('successHaptic()');
    const take = press.indexOf('capturePhotoToFile');
    expect(haptic).toBeGreaterThan(-1);
    expect(haptic).toBeLessThan(take);
    expect(press.indexOf('if (!reduceMotion)')).toBeLessThan(take);
    expect(press.indexOf('Animated.timing(dim')).toBeLessThan(take);
    expect(press).toContain('onDidCapturePhoto: sensorDone');
    // The photo is frozen over the feed and handed back in the same moment.
    expect(press).toMatch(/setFrozen\(photo\.uri\);\s*onPhoto\(photo\);/);
    expect(src).toMatch(/\{frozen \? \(\s*<Image\s*source=\{\{ uri: frozen \}\}\s*resizeMode="cover"/);
  });
});

describe('the photo is saved behind its preview', () => {
  it('shows the photo (saving) before a slow prepare and upload resolve', async () => {
    const upload = deferred<boolean>();
    const states: (PhotoSaveStatus | null)[] = [];
    const save = savePhoto(() => upload.promise, (s) => states.push(s));
    // Synchronously: the preview is already drawn, nothing has resolved.
    expect(states).toEqual(['saving']);
    await flush();
    expect(states).toEqual(['saving']);
    upload.resolve(true);
    await expect(save).resolves.toBe(true);
    expect(states).toEqual(['saving', null]);
  });

  it('keeps the photo with a failure when the upload fails or throws', async () => {
    const refused: (PhotoSaveStatus | null)[] = [];
    await expect(savePhoto(async () => false, (s) => refused.push(s))).resolves.toBe(false);
    expect(refused).toEqual(['saving', 'failed']);
    const thrown: (PhotoSaveStatus | null)[] = [];
    await expect(savePhoto(() => Promise.reject(new Error('offline')), (s) => thrown.push(s))).resolves.toBe(false);
    expect(thrown).toEqual(['saving', 'failed']);
  });

  it('is pinned to its document, and Continue waits only while it saves', () => {
    const pending = { key: 'bank-statement', uri: 'file:///p.jpg', status: 'saving' as const };
    expect(pendingFor(pending, 'bank-statement')).toBe(pending);
    expect(pendingFor(pending, 'utility-bill')).toBeNull();
    expect(photoSaving(pending)).toBe(true);
    expect(photoSaving({ ...pending, status: 'failed' })).toBe(false);
    expect(photoSaving(null)).toBe(false);
  });

  it('the preview card draws the photo itself, with Try again and Retake on a failure', () => {
    const card = code('components/PendingPhotoCard.tsx');
    expect(card).toContain('preview={{ uri: pending.uri, isPdf: false }}');
    expect(card).toContain('ticked={false}');
    expect(card).toContain('t(PHOTO_SAVE_COPY.retake)');
    expect(card).toContain('t(PHOTO_SAVE_COPY.retry)');
    expect(card).toMatch(/saving \? null : \(/);
    expect(card).toContain("label={t(PHOTO_SAVE_COPY.saving)}");
  });

  it('every photo step shows it at once and reads "Saving…" on Continue', () => {
    for (const rel of [
      'screens/ProofOfAddressStep.tsx',
      'screens/SupportingDocumentsStep.tsx',
      'screens/BusinessDocumentsStep.tsx',
    ]) {
      expect({ rel, saving: code(rel).includes('<SavingContinue />') }).toEqual({ rel, saving: true });
    }
    expect(code('screens/ProofOfAddressStep.tsx')).toContain('<PendingPhotoCard');
    expect(code('screens/SupportingDocumentCard.tsx')).toContain('<PendingPhotoCard');
    expect(code('screens/business-documents/DocumentUploadCard.tsx')).toContain('<PendingPhotoCard');
    // The camera's photo starts the save; it is still tagged as taken by the camera.
    expect(code('screens/usePoaAttach.ts')).toMatch(/photoSave\.start\('', photo, \(taken\) => uploadPhoto\(taken, 'proof-of-address\.jpg', 'camera'\)\)/);
    expect(code('screens/useBusinessDocumentAttach.ts')).toMatch(/photoSave\.start\(slot\.key, photo, \(taken\) => attachPhoto\(slot, taken, `\$\{slot\.key\}\.jpg`, 'camera'\)\)/);
  });
});
