import type { ReactElement } from 'react';

import type { HookRunner } from './helpers/hookRunner';
import type { PhoneNumberInputHandle } from '../components/PhoneNumberInput';

// ─── The phone field filled on purpose (the tester's Test data, 2026-12-13) ──
//
// The field's `value` is a one-way seed, so a picked test number goes in
// through its handle: the dial code follows the row's country, the number is
// shown nationally, onChange hears it as typing would, and the country is told
// outward (the first one included) so the test numbers follow it. Called as a
// function with its hooks kept by the hook runner; no renderer is installed.

jest.mock('react', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHookRunner } = jest.requireActual('./helpers/hookRunner') as typeof import('./helpers/hookRunner');
  const runner = createHookRunner();
  return {
    ...(jest.requireActual('react') as object),
    __runner: runner,
    useState: runner.useState,
    useRef: runner.useRef,
    useEffect: runner.useEffect,
    useMemo: <T>(make: () => T) => make(),
    useImperativeHandle: <T>(ref: { current: T | null } | null, make: () => T) => {
      if (ref) ref.current = make();
    },
  };
});
jest.mock('react-native', () => ({ View: 'View', Pressable: 'Pressable', StyleSheet: { hairlineWidth: 1 } })
);
jest.mock('../components/runtime', () => ({ useTheme: () => ({ colors: {} }) }));
jest.mock('../components/Typography', () => ({ UiText: 'UiText' }));
jest.mock('../components/UiInput', () => ({ UiInput: 'UiInput' }));
jest.mock('../components/FieldTextInput', () => ({ FieldTextInput: 'FieldTextInput' }));
jest.mock('../components/UiField', () => ({ useFieldControl: () => null }));
jest.mock('../components/Icon', () => ({ Icon: 'Icon' }));
jest.mock('../components/CountryFlag', () => ({ CountryFlag: 'CountryFlag' }));
jest.mock('../components/DialCodePicker', () => ({ DialCodePicker: 'DialCodePicker' }));
jest.mock('../i18n/useFlowLanguage', () => ({ useFlowLanguage: () => ({ code: 'en' }) }));
jest.mock('../i18n/useText', () => ({
  useText: () => (jest.requireActual('../i18n/translate') as typeof import('../i18n/translate')).defaultText,
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const runner = (require('react') as { __runner: HookRunner }).__runner;
const { PhoneNumberInput } = require('../components/PhoneNumberInput') as typeof import('../components/PhoneNumberInput');
/* eslint-enable @typescript-eslint/no-require-imports */

type El = ReactElement<Record<string, unknown>>;
const kids = (el: unknown): El[] => {
  if (Array.isArray(el)) return el.flatMap(kids);
  if (!el || typeof el !== 'object' || !('props' in el)) return [];
  return [el as El, ...kids((el as El).props.children)];
};
const shownNumber = (tree: unknown) => kids(tree).find((k) => k.type === 'UiInput')!.props.value;
const dialCode = (tree: unknown) => kids(tree).find((k) => k.type === 'CountryFlag')!.props.country;

beforeEach(() => runner.reset());

describe('the phone field filled from a test number', () => {
  const setup = (defaultCountry: string, countries?: string[]) => {
    const changes: Array<{ e164: string; isValid: boolean; country: string }> = [];
    const countriesTold: string[] = [];
    const handle: { current: PhoneNumberInputHandle | null } = { current: null };
    const draw = () =>
      runner.render(() =>
        PhoneNumberInput({
          defaultCountry,
          countries,
          onChange: (v) => changes.push(v),
          onCountryChange: (c) => countriesTold.push(c),
          handleRef: handle,
        }),
      );
    return { changes, countriesTold, handle, draw };
  };

  it('tells the first dial-code country, then each change', () => {
    const { countriesTold, handle, draw } = setup('GB');
    draw();
    expect(countriesTold).toEqual(['GB']);
    handle.current!.fill('+2348021234100', 'NG');
    draw();
    expect(countriesTold).toEqual(['GB', 'NG']);
  });

  it('sets the dial code from the row, shows the number nationally and emits it', () => {
    const { changes, handle, draw } = setup('GB');
    let tree = draw();
    expect(dialCode(tree)).toBe('GB');
    handle.current!.fill('+2348021234100', 'NG');
    tree = draw();
    expect(dialCode(tree)).toBe('NG');
    expect(shownNumber(tree)).toBe('802 123 4100');
    expect(changes.at(-1)).toEqual({ e164: '+2348021234100', isValid: true, country: 'NG' });
  });

  it('lands again after the person cleared the same number', () => {
    const { changes, handle, draw } = setup('NG');
    let tree = draw();
    handle.current!.fill('+2348021234100', 'NG');
    tree = draw();
    (kids(tree).find((k) => k.type === 'UiInput')!.props.onChangeText as (t: string) => void)('');
    tree = draw();
    expect(shownNumber(tree)).toBe('');
    handle.current!.fill('+2348021234100', 'NG');
    tree = draw();
    expect(shownNumber(tree)).toBe('802 123 4100');
    expect(changes.at(-1)?.e164).toBe('+2348021234100');
  });

  it('takes the country from the number when the row names another calling code', () => {
    const { handle, draw } = setup('NG');
    draw();
    handle.current!.fill('+254712345678', 'NG');
    const tree = draw();
    expect(dialCode(tree)).toBe('KE');
    expect(shownNumber(tree)).toBe('712 345678');
  });

  it('leaves the field alone for a value that is not a number', () => {
    const { changes, handle, draw } = setup('NG');
    draw();
    handle.current!.fill('not a number', 'NG');
    expect(shownNumber(draw())).toBe('');
    expect(changes).toEqual([]);
  });
});
