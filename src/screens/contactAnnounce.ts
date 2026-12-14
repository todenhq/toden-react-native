import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { defaultPollTimers, type PollTimers } from '../lib/challenge-poller';

// ---------------------------------------------------------------------------
// How the engine panel's status line and alerts reach a screen reader.
//
// Android speaks a live region when its content CHANGES; a region inserted
// already holding its text is skipped (review A2). So each region mounts
// empty and is filled after a 150 ms settle (`useFilledAfterSettle`, the
// web's STATUS_REGION_SETTLE_MS: an effect alone can land in the same frame
// on Fabric, M5R2-09). When its key changes (a new code: the code epoch) it
// empties and refills the same way, so the same words count as a change
// (M5R2-03). iOS has no live regions and `accessibilityRole="alert"` posts
// nothing, so the words are announced (review A1), once per change of key:
// a rebuild, or strict mode running an effect twice, says nothing; a key
// that went back to null speaks again next time. Each one is queued behind
// speech already playing (`speak`, M5R3-A11Y-06). The status line's key is
// `${codeEpoch}:${statusKey}` (`statusAnnounceKey`). The rules are plain
// functions with injected timers, so jest (node, no renderer) drives them.
// ---------------------------------------------------------------------------

export const STATUS_REGION_SETTLE_MS = 150;

export type Announcer = (key: string | null, text: string | null) => void;

type QueuedInfo = { announceForAccessibilityWithOptions?: (text: string, options: { queue?: boolean }) => void };

/**
 * One announcement, queued on iOS behind speech already playing, so the
 * status line and the alert of one commit are both heard (M5R3-A11Y-06).
 * Falls back to the plain call where the queued one is missing.
 */
export function speak(text: string): void {
  const queued = (AccessibilityInfo as QueuedInfo).announceForAccessibilityWithOptions;
  if (queued) queued(text, { queue: true });
  else AccessibilityInfo.announceForAccessibility(text);
}

/** Announces `text` on the given platforms each time `key` changes to something new. */
export function createAnnouncer(platforms: ReadonlyArray<string>): Announcer {
  let said: string | null = null;
  return (key, text) => {
    if (key === said) return;
    said = key;
    if (key !== null && text && platforms.includes(Platform.OS)) speak(text);
  };
}

/** iOS only: Android hears the live region instead. */
export const createIosAnnouncer = (): Announcer => createAnnouncer(['ios']);

/** A new code is a new announcement, even with the same status word (M5R2-03). */
export const statusAnnounceKey = (codeEpoch: number, statusKey: string | null): string | null =>
  statusKey === null ? null : `${codeEpoch}:${statusKey}`;

const UNSET = Symbol('unset');

/** Reports `onSettled(key)` 150 ms after each new key; a region shows its words only for that key. */
export function createSettledFill(timers: PollTimers, onSettled: (key: unknown) => void) {
  let handle: unknown = null;
  let current: unknown = UNSET;
  const clear = (): void => {
    if (handle !== null) timers.clear(handle);
    handle = null;
  };
  return {
    key(next: unknown): void {
      if (next === current) return;
      current = next;
      clear();
      handle = timers.set(() => {
        handle = null;
        onSettled(next);
      }, STATUS_REGION_SETTLE_MS);
    },
    /** Unmount; a remount with the same key fills again (strict mode). */
    dispose(): void {
      clear();
      current = UNSET;
    },
  };
}

/**
 * Whether a live region shows its content: false on mount and for a new
 * `key`, true 150 ms later. Read in render (the settled key against this
 * render's key), so a new code empties the region in the same render that
 * carries it, never one commit later with the new words already showing.
 */
export function useFilledAfterSettle(key: unknown = 0): boolean {
  const [settled, setSettled] = useState<{ key: unknown }>({ key: UNSET });
  const fill = useRef<ReturnType<typeof createSettledFill> | null>(null);
  fill.current ??= createSettledFill(defaultPollTimers, (k) => setSettled({ key: k }));
  const current = fill.current;
  useEffect(() => current.key(key), [current, key]);
  useEffect(() => () => current.dispose(), [current]);
  return settled.key === key;
}

/** Announces `text` each time `key` changes to something new (iOS unless told otherwise). */
export function useAnnouncement(key: string | null, text: string | null, platforms: ReadonlyArray<string> = ['ios']): void {
  const announcer = useRef<Announcer | null>(null);
  announcer.current ??= createAnnouncer(platforms);
  const say = announcer.current;
  useEffect(() => say(key, text), [say, key, text]);
}

/** iOS: announces `text` each time `key` changes to something new. */
export const useIosAnnouncement = (key: string | null, text: string | null): void => useAnnouncement(key, text);
