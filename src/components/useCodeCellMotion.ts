import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';

import { cellPopDelay, type CodeCellMotion } from '../lib/contact-code-screen';
import { tapHaptic } from '../services/haptics';

// ---------------------------------------------------------------------------
// The code boxes' motion (components/ContactCodeEntry.tsx), split out so jest
// can drive it under the hook runner. One Animated.Value per box, made once
// and kept across renders; a character's arrival starts its pop. The new
// values are set before paint (a layout effect), so a new character never
// shows at full size for a frame and then snaps: that flash, followed by a
// pop the eye reads as the same frame, is what made the earlier pop hard to
// see. Under reduced motion every value jumps.
// ---------------------------------------------------------------------------

/**
 * Each box's character entrance: new characters pop in (a paste cascades),
 * removed ones fade out while their old character is kept as a ghost.
 */
export function useCellMotion(code: string, codeLength: number, motion: CodeCellMotion): { values: Animated.Value[]; ghost: string } {
  const values = useRef<Animated.Value[]>([]);
  while (values.current.length < codeLength) values.current.push(new Animated.Value(1));
  const previous = useRef(code);
  const [ghost, setGhost] = useState('');
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = code;
    if (code.length > before.length) {
      for (let i = before.length; i < code.length && i < codeLength; i += 1) {
        const value = values.current[i]!;
        if (motion.pop === 0) {
          value.setValue(1);
          continue;
        }
        value.setValue(0);
        Animated.timing(value, {
          toValue: 1,
          duration: motion.pop,
          delay: cellPopDelay(i, before.length, motion),
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      }
      return;
    }
    if (code.length < before.length) {
      if (motion.fade === 0) return;
      setGhost(before);
      const fades = values.current.slice(code.length, before.length).map((value) =>
        Animated.timing(value, { toValue: 0, duration: motion.fade, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      );
      Animated.parallel(fades).start(() => {
        setGhost('');
        for (let i = code.length; i < before.length; i += 1) values.current[i]?.setValue(1);
      });
    }
  }, [code, codeLength, motion]);
  return { values: values.current, ghost };
}

/** The row's shake on each new wrong code: a few steps either side, back to rest, felt as a tap. */
export function useShake(wrongCodes: number, motion: CodeCellMotion): Animated.Value {
  const shake = useRef(new Animated.Value(0)).current;
  const seen = useRef(wrongCodes);
  useEffect(() => {
    if (wrongCodes <= seen.current) return;
    seen.current = wrongCodes;
    // Felt as well as seen; the haptic stays under reduced motion.
    tapHaptic();
    if (motion.shake === 0) return;
    const d = motion.shakeDistance;
    const step = motion.shake / 5;
    const to = (toValue: number) => Animated.timing(shake, { toValue, duration: step, easing: Easing.linear, useNativeDriver: true });
    Animated.sequence([to(d), to(-d), to(d / 2), to(-d / 2), to(0)]).start();
  }, [wrongCodes, motion, shake]);
  return shake;
}

/** The focus ring's offset, gliding between boxes (instant under reduced motion). */
export function useRingPosition(active: number, pitch: number, motion: CodeCellMotion): Animated.Value {
  const x = useRef(new Animated.Value(active * pitch)).current;
  useEffect(() => {
    if (motion.pop === 0) {
      x.setValue(active * pitch);
      return;
    }
    Animated.timing(x, { toValue: active * pitch, duration: motion.pop, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [active, pitch, motion, x]);
  return x;
}
