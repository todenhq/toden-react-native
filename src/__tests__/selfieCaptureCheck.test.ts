import {
  MAX_FORCED_SELFIE_RETAKES,
  selfieCheckColour,
  selfieCheckProblem,
  selfieProblemMessage,
  selfieRetakeAdvice,
  type SelfieCaptureCheckResult,
} from '../lib/selfieCaptureCheck';

// The web SDK's lib/selfie-capture-check.test.ts, for the same rules. Moved
// from src/lib, where the test runner (testMatch: __tests__) never ran it.

describe('selfieRetakeAdvice', () => {
  it('asks nothing of a selfie the comparison can read, or when the check could not answer', () => {
    expect(selfieRetakeAdvice({ face: true, usable: true, problem: null }, 0)).toBeNull();
    expect(selfieRetakeAdvice({ face: null, usable: null, problem: null }, 0)).toBeNull();
    expect(selfieRetakeAdvice(null, 0)).toBeNull();
  });

  it('holds Continue back when no face could be read, until the retakes run out', () => {
    expect(selfieRetakeAdvice({ face: false, usable: false, problem: 'no_face' }, 0)).toEqual({ problem: 'no_face', canContinue: false });
    expect(selfieRetakeAdvice({ face: false, usable: false, problem: 'no_face' }, MAX_FORCED_SELFIE_RETAKES)).toEqual({ problem: 'no_face', canContinue: true });
  });

  it('asks for a retake of a blurry, dark or distant face, with Continue anyway', () => {
    for (const problem of ['blurry', 'dark', 'small'] as const) {
      expect(selfieRetakeAdvice({ face: true, usable: false, problem }, 0)).toEqual({ problem, canContinue: true });
    }
  });
});

describe('the reason (servers from 2026-12-09)', () => {
  const colourless = { face: true, usable: false, problem: 'dark', colour: false, reason: 'no_colour' } as const;

  it('reads no_colour ahead of the problem older SDKs are told', () => {
    expect(selfieCheckProblem(colourless)).toBe('no_colour');
    // Held back as no_face is, until the retakes run out.
    expect(selfieRetakeAdvice(colourless, 0)).toEqual({ problem: 'no_colour', canContinue: false });
    expect(selfieRetakeAdvice(colourless, MAX_FORCED_SELFIE_RETAKES - 1)).toEqual({ problem: 'no_colour', canContinue: false });
    expect(selfieRetakeAdvice(colourless, MAX_FORCED_SELFIE_RETAKES)).toEqual({ problem: 'no_colour', canContinue: true });
    expect(selfieProblemMessage('no_colour')).toBe(
      'Your camera is showing a black and white picture. Turn on a light, or switch to another camera.',
    );
  });

  it('falls back to the problem for a reason this build does not know', () => {
    const later = { face: true, usable: false, problem: 'blurry', reason: 'glare' } as unknown as SelfieCaptureCheckResult;
    expect(selfieRetakeAdvice(later, 0)).toEqual({ problem: 'blurry', canContinue: true });
  });

  it('behaves as before without a reason', () => {
    expect(selfieRetakeAdvice({ face: true, usable: false, problem: 'dark' }, 0)).toEqual({ problem: 'dark', canContinue: true });
    expect(selfieRetakeAdvice({ face: true, usable: true, problem: null, reason: null, colour: true }, 0)).toBeNull();
    expect(selfieCheckProblem({ face: true, usable: false, problem: 'small', reason: 42 } as unknown as SelfieCaptureCheckResult)).toBe('small');
    expect(selfieCheckProblem({ face: true, usable: false, problem: 'weird' } as unknown as SelfieCaptureCheckResult)).toBeNull();
  });

  it('reads whether the selfie has colour, and nothing from an older server', () => {
    expect(selfieCheckColour(colourless)).toBe(false);
    expect(selfieCheckColour({ face: true, usable: true, problem: null, colour: true })).toBe(true);
    expect(selfieCheckColour({ face: true, usable: true, problem: null })).toBeNull();
    expect(selfieCheckColour({ face: true, usable: true, problem: null, colour: 'no' } as unknown as SelfieCaptureCheckResult)).toBeNull();
    expect(selfieCheckColour(null)).toBeNull();
  });
});

describe('selfieProblemMessage', () => {
  it('says what to do', () => {
    expect(selfieProblemMessage('no_face')).toMatch(/could not see your face/);
    expect(selfieProblemMessage('dark')).toMatch(/brighter/);
    expect(selfieProblemMessage('small')).toMatch(/closer/);
  });
});
