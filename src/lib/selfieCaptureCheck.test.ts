import { MAX_FORCED_SELFIE_RETAKES, selfieProblemMessage, selfieRetakeAdvice } from './selfieCaptureCheck';

// The web SDK's lib/selfie-capture-check.test.ts, for the same rules.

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

describe('selfieProblemMessage', () => {
  it('says what to do', () => {
    expect(selfieProblemMessage('no_face')).toMatch(/could not see your face/);
    expect(selfieProblemMessage('dark')).toMatch(/brighter/);
    expect(selfieProblemMessage('small')).toMatch(/closer/);
  });
});
