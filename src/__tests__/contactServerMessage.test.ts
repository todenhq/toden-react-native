import { engineErrorText, refusalText } from '../lib/contact-engine-copy';
import { defaultText } from '../i18n/translate';

// ─── Core's own `message` is shown only when it is usable (round 5, F5) ──────
//
// 1 to 200 characters after trimming, then shown trimmed: the string that was
// measured is the string that is shown (round 6, M5-SEC6-05). Anything else
// (empty, blank, longer, not a string) reads the SDK's own words. A
// customer's override still wins.

const KEY = 'contact.error.engineUnavailable';
const own = defaultText(KEY);
const text = (serverMessage: string | null | undefined, texts?: Parameters<typeof refusalText>[0]['texts']) =>
  refusalText({ key: KEY, serverMessage, texts, t: defaultText });

describe('the server message', () => {
  it('is shown trimmed when it is 1 to 200 characters once trimmed', () => {
    expect(text('  Codes are briefly unavailable.  ')).toBe('Codes are briefly unavailable.');
    expect(text('x')).toBe('x');
    expect(text('a'.repeat(200))).toBe('a'.repeat(200));
  });

  it('is replaced by the SDK words when empty, blank, over 200 characters or missing', () => {
    expect(text('')).toBe(own);
    expect(text('   \n ')).toBe(own);
    expect(text('a'.repeat(201))).toBe(own);
    expect(text(`  ${'a'.repeat(201)}  `)).toBe(own);
    expect(text(null)).toBe(own);
    expect(text(undefined)).toBe(own);
  });

  it('counts the trimmed length, so padding does not push a message over', () => {
    expect(text(` ${'a'.repeat(200)} `)).toBe('a'.repeat(200));
  });

  it('never shows padding: a message wrapped in blank lines cannot push the controls away', () => {
    expect(text(`${'\n'.repeat(5000)}Service busy${'\n'.repeat(5000)}`)).toBe('Service busy');
  });

  it('never beats a customer override', () => {
    expect(text('Core says this.', { en: { [KEY]: 'Our own words.' } })).toBe('Our own words.');
    expect(text('a'.repeat(300), { en: { [KEY]: 'Our own words.' } })).toBe('Our own words.');
  });

  it('applies to the alert the engine writes', () => {
    const error = { key: KEY, source: 'engine' as const, serverMessage: 'a'.repeat(250), cause: null };
    expect(engineErrorText(error, { t: defaultText })).toBe(own);
  });
});
