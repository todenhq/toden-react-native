import type { ReactElement } from 'react';

import type { HookRunner } from './helpers/hookRunner';
import { codeCellMotion } from '../lib/contact-code-screen';

// ─── The code boxes: equal sizes, the paste row, and the motion ─────────────
//
// The code boxes in the form fields' look (user, 2026-12-13, React Native):
// N boxes of exactly the same size (equal flex, the input height, the field
// border width and colour, the field corner), focus drawn as UiField's ring
// outside the box, which takes no room, so the focused last box is never the
// odd one out; and no Paste code. And
// the motion the user could not see on the iPhone: each arriving character
// starts its own timing (pop 160 ms from 0.85, a paste cascading 35 ms
// apart), a wrong code starts the shake, and reduced motion starts none.

type Timing = { value: MockValue; config: Record<string, unknown> };
class MockValue {
  current: number;
  constructor(v: number) {
    this.current = v;
  }
  setValue(v: number) {
    this.current = v;
  }
  interpolate(c: unknown) {
    return { interpolated: c };
  }
}
const mockAnim = { timings: [] as Timing[], sequences: 0, haptics: 0, reduce: false };

jest.mock('react-native', () => {
  const run = { start: (cb?: () => void) => cb?.() };
  return {
    View: 'View', Pressable: 'Pressable', TextInput: 'TextInput', Platform: { OS: 'ios' },
    Animated: {
      Value: MockValue,
      View: 'Animated.View',
      timing: (value: MockValue, config: Record<string, unknown>) => {
        mockAnim.timings.push({ value, config });
        return run;
      },
      parallel: () => run,
      sequence: () => {
        mockAnim.sequences += 1;
        return run;
      },
    },
    Easing: { out: (e: unknown) => e, cubic: 'cubic', quad: 'quad', linear: 'linear' },
  };
});
jest.mock('react', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHookRunner } = jest.requireActual('./helpers/hookRunner') as typeof import('./helpers/hookRunner');
  const runner = createHookRunner();
  return {
    ...(jest.requireActual('react') as object), __runner: runner,
    useRef: runner.useRef, useState: runner.useState, useEffect: runner.useEffect, useLayoutEffect: runner.useEffect,
    useMemo: <T>(fn: () => T) => fn(),
  };
});
jest.mock('../services/haptics', () => ({ tapHaptic: () => (mockAnim.haptics += 1) }));
jest.mock('../components/StaggerIn', () => ({ useReduceMotion: () => mockAnim.reduce }));
jest.mock('../components/runtime', () => ({
  useTheme: () => ({ colors: { primary: '#5645F5', border: '#D3CFFC', background: '#FFF', textDark: '#070330', textSecondary: '#555', error: '#BD1B09', success: '#0DA211' } }),
}));
jest.mock('../components/Typography', () => ({ UiText: 'UiText' }));
jest.mock('../components/Icon', () => ({ Icon: 'Icon' }));
jest.mock('../components/UiInput', () => ({ UiInput: 'UiInput' }));
jest.mock('../components/UiField', () => ({ FieldLabel: 'FieldLabel', FIELD_BOX: { border: 1, ringWidth: 2, ringOffset: 2, labelGap: 10 } }));
jest.mock('../i18n/useText', () => ({
  useText: () => (jest.requireActual('../i18n/translate') as typeof import('../i18n/translate')).defaultText,
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const runner = (require('react') as { __runner: HookRunner }).__runner;
const { useCellMotion, useShake } = require('../components/useCodeCellMotion') as typeof import('../components/useCodeCellMotion');
const { ContactCodeEntry, OTP_BOX_HEIGHT, OTP_BOX_WIDTH } = require('../components/ContactCodeEntry') as typeof import('../components/ContactCodeEntry');
/* eslint-enable @typescript-eslint/no-require-imports */

type El = ReactElement<Record<string, unknown>>;
const kids = (el: unknown): El[] => {
  if (Array.isArray(el)) return el.flatMap(kids);
  if (!el || typeof el !== 'object' || !('props' in el)) return [];
  return [el as El, ...kids((el as El).props.children)];
};

beforeEach(() => {
  runner.reset();
  Object.assign(mockAnim, { timings: [], sequences: 0, haptics: 0, reduce: false });
});

describe('a character arriving', () => {
  const motion = codeCellMotion(false);

  it('starts its own pop: from hidden to 1 in 160 ms, scaled from 0.85', () => {
    runner.render(() => useCellMotion('', 6, motion));
    const { values } = runner.render(() => useCellMotion('4', 6, motion));
    expect(mockAnim.timings).toHaveLength(1);
    expect(mockAnim.timings[0]!.value).toBe(values[0]);
    expect(mockAnim.timings[0]!.config).toMatchObject({ toValue: 1, duration: 160, delay: 0, useNativeDriver: true });
    expect(motion.popFrom).toBe(0.85);
  });

  it('cascades a paste left to right, 35 ms apart, from the first new box', () => {
    runner.render(() => useCellMotion('1', 6, motion));
    runner.render(() => useCellMotion('1234', 6, motion));
    expect(mockAnim.timings.map((x) => x.config.delay)).toEqual([0, 35, 70]);
  });

  it('keeps each box its one value across renders, and a re-render with the same code starts nothing', () => {
    const first = runner.render(() => useCellMotion('12', 6, motion)).values;
    runner.render(() => useCellMotion('12', 6, motion));
    expect(runner.render(() => useCellMotion('12', 6, motion)).values).toBe(first);
    expect(mockAnim.timings).toHaveLength(0);
  });

  it('fades a deleted one out in 100 ms', () => {
    runner.render(() => useCellMotion('12', 6, motion));
    runner.render(() => useCellMotion('1', 6, motion));
    expect(mockAnim.timings.map((x) => x.config)).toEqual([expect.objectContaining({ toValue: 0, duration: 100 })]);
  });

  it('starts nothing under reduced motion: the character is simply there', () => {
    const reduced = codeCellMotion(true);
    runner.render(() => useCellMotion('', 6, reduced));
    const { values } = runner.render(() => useCellMotion('1234', 6, reduced));
    expect(mockAnim.timings).toHaveLength(0);
    expect(values.slice(0, 4).map((v) => (v as unknown as MockValue).current)).toEqual([1, 1, 1, 1]);
  });
});

describe('a wrong code', () => {
  it('shakes once per wrong code, felt as a tap; reduced motion keeps only the tap', () => {
    runner.render(() => useShake(0, codeCellMotion(false)));
    runner.render(() => useShake(1, codeCellMotion(false)));
    runner.render(() => useShake(1, codeCellMotion(false)));
    expect([mockAnim.sequences, mockAnim.haptics]).toEqual([1, 1]);
    runner.reset();
    runner.render(() => useShake(0, codeCellMotion(true)));
    runner.render(() => useShake(1, codeCellMotion(true)));
    expect([mockAnim.sequences, mockAnim.haptics]).toEqual([1, 2]);
    expect(codeCellMotion(false)).toMatchObject({ shake: 300, shakeDistance: 8 });
  });
});

describe('the boxes', () => {
  const entry = (code: string) =>
    runner.render(() => ContactCodeEntry({ code, onChange: () => undefined, codeLength: 6, style: 'segmented', label: '6-digit code' }));
  const segmented = (tree: unknown) => {
    const seg = kids(tree).find((k) => typeof k.type === 'function' && (k.type as { name?: string }).name === 'SegmentedCode')!;
    runner.reset();
    return () => runner.render(() => (seg.type as (p: unknown) => El)(seg.props));
  };

  it('draws every box in the field look at one fixed size, not stretched, the focused last box included', () => {
    const render = segmented(entry('12345'));
    let tree = render();
    (kids(tree).find((k) => k.type === 'Animated.View')!.props.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { width: 340 } } });
    (kids(tree).find((k) => k.type === 'TextInput')!.props.onFocus as () => void)();
    tree = render();
    const boxes = kids(tree).filter((k) => String(k.props.testID ?? '').startsWith('contact-code-box-'));
    expect(boxes).toHaveLength(6);
    const look = (b: El) => {
      const s = b.props.style as Record<string, unknown>;
      return [s.width, s.height, s.flex, s.borderWidth, s.borderColor, s.borderRadius, s.backgroundColor];
    };
    // 48 wide (sizing.inputHeight), 64 tall (plus spacing.md), the input border, corner and page colour.
    for (const box of boxes) expect(look(box)).toEqual([48, 64, undefined, 1, '#D3CFFC', 12, '#FFF']);
    expect([OTP_BOX_WIDTH, OTP_BOX_HEIGHT]).toEqual([48, 64]);
    // From the start edge, not stretched across the width.
    const row = kids(tree).find((k) => k.type === 'Pressable')!;
    expect((row.props.style as Record<string, unknown>).alignSelf).toBe('flex-start');
    // Focus is UiField's: a 2 primary ring drawn outside the box, over the row.
    const ring = kids(tree).find((k) => k.type === 'Animated.View' && (k.props.style as Record<string, unknown>)?.position === 'absolute')!;
    expect(ring.props.style).toMatchObject({ borderWidth: 2, borderColor: '#5645F5', left: -5, top: -5, width: 58, height: 74 });
  });

  it('narrows the boxes only when the row cannot hold them all', () => {
    const render = segmented(runner.render(() => ContactCodeEntry({ code: '', onChange: () => undefined, codeLength: 8, style: 'segmented' })));
    const tree = render();
    (kids(tree).find((k) => k.type === 'Animated.View')!.props.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { width: 320 } } });
    const box = kids(render()).find((k) => k.props.testID === 'contact-code-box-0')!;
    expect((box.props.style as Record<string, unknown>).width).toBe((320 - 8 * 7) / 8);
  });

  it('labels the boxes with the fields\u2019 label and draws no Paste code', () => {
    const tree = entry('');
    expect(kids(tree).find((k) => k.type === 'FieldLabel')!.props).toMatchObject({ label: '6-digit code', spoken: false });
    expect(kids(tree).some((k) => k.props.testID === 'contact-code-paste' || k.props.children === 'Paste code')).toBe(false);
  });

  it('keeps the platform code autofill on the one input', () => {
    const render = segmented(entry(''));
    const input = kids(render()).find((k) => k.type === 'TextInput')!;
    expect(input.props).toMatchObject({ textContentType: 'oneTimeCode', autoComplete: 'one-time-code' });
  });
});
