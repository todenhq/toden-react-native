import { createResendFocusWatch, resendFocusTarget } from '../lib/contact-resend-focus';

// ─── The focus hand-off falls back to the step heading (round 5, F6) ─────────
//
// Web's rule has three cases: the code field when it takes a code, else the
// primary, else (the primary cannot take focus, for example while a check is
// out) the step heading. React Native had the first two; a hand-off to a
// disabled primary dropped a screen-reader user at the top of the sheet.

describe('resendFocusTarget', () => {
  it('the code field wins whenever it takes a code', () => {
    expect(resendFocusTarget('button', 'note', 'enabled', true)).toBe('code');
    expect(resendFocusTarget('button', 'none', 'enabled', false)).toBe('code');
  });

  it('the primary takes focus when it can', () => {
    expect(resendFocusTarget('button', 'none', 'disabled', true)).toBe('primary');
    expect(resendFocusTarget('button', 'none', 'none', true)).toBe('primary');
  });

  it('the step heading takes it when the code field is off and the primary cannot', () => {
    expect(resendFocusTarget('button', 'none', 'disabled', false)).toBe('heading');
    expect(resendFocusTarget('button', 'note', 'none', false)).toBe('heading');
  });

  it('hands nothing on while the control is still a button, or was not one', () => {
    expect(resendFocusTarget('button', 'button', 'disabled', false)).toBeNull();
    expect(resendFocusTarget('none', 'none', 'disabled', false)).toBeNull();
    expect(resendFocusTarget('note', 'none', 'disabled', false)).toBeNull();
  });
});

describe('createResendFocusWatch', () => {
  it('passes whether the primary can take focus on to the rule', () => {
    const watch = createResendFocusWatch('button');
    watch.tapped();
    expect(watch.commit('none', false, 'disabled', false)).toBe('heading');
    const again = createResendFocusWatch('button');
    again.tapped();
    expect(again.commit('none', false, 'disabled', true)).toBe('primary');
  });
});
