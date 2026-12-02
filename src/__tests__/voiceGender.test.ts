// An open choice of gender (`any`, and `off`'s fallback) settles on a female
// voice for about 95 people in 100: calmer and more soothing (2026-12-02).
import { FEMALE_VOICE_SHARE, openVoiceGender, pickVoice } from '../liveness/voicePhrases';

const manifest = {
  voices: {
    tolani: { country: 'NG', gender: 'female', languages: ['en'] },
    tunde: { country: 'NG', gender: 'male', languages: ['en'] },
  },
} as unknown as Parameters<typeof pickVoice>[0];

describe('the voice an open choice settles on', () => {
  it('is female for about 95 people in 100, the same for one person every time', () => {
    const female = Array.from({ length: 2000 }, (_, i) => openVoiceGender(`person-${i}`)).filter((g) => g === 'female').length;
    expect(FEMALE_VOICE_SHARE).toBe(95);
    expect(female / 2000).toBeGreaterThan(0.92);
    expect(female / 2000).toBeLessThan(0.98);
    expect(openVoiceGender('person-7')).toBe(openVoiceGender('person-7'));
  });

  it('picks a female voice for a female-leaning person on `any`, and leaves a named gender alone', () => {
    const seed = Array.from({ length: 50 }, (_, i) => `s${i}`).find((s) => openVoiceGender(s) === 'female')!;
    expect(pickVoice(manifest, { language: 'en', applicant: { choice: 'any', country: 'NG', seed } as never })).toBe('tolani');
    expect(pickVoice(manifest, { language: 'en', applicant: { choice: 'male', country: 'NG', seed } as never })).toBe('tunde');
  });
});
