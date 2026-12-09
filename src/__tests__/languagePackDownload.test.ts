// The flow's language pack is downloaded from Core and kept on the device
// (i18n/language-pack.ts): fetched once, revalidated with its version, kept
// through a failed network, and never fetched for English.

const disk = new Map<string, Record<string, unknown>>();
jest.mock('../presence/fs', () => ({
  readJsonFile: (name: string) => disk.get(name) ?? {},
  writeJsonFile: (name: string, value: Record<string, unknown>) => disk.set(name, value),
}));

import {
  fetchLanguagePack,
  heldPack,
  languagePack,
  packUrl,
  parsePack,
  regionsIn,
  resetLanguagePacksForTests,
} from '../i18n/language-pack';

const PACK = { code: 'fr', version: 'v1', texts: { Continue: 'Continuer' }, regions: { NG: 'Nigéria' } };

function response(status: number, body?: unknown): Response {
  return { status, ok: status >= 200 && status < 300, json: async () => body } as unknown as Response;
}

describe('downloaded language packs', () => {
  const fetchMock = jest.fn();
  beforeEach(() => {
    disk.clear();
    resetLanguagePacksForTests();
    fetchMock.mockReset();
    (globalThis as { fetch: unknown }).fetch = fetchMock;
  });

  it('builds the pack URL on the server the SDK talks to', () => {
    expect(packUrl('https://api.example.test/', 'pt-BR')).toBe('https://api.example.test/api/kyc/assets/i18n/pt-BR.json');
  });

  it('downloads a pack, keeps it on disk, and serves it without the network next time', async () => {
    fetchMock.mockResolvedValueOnce(response(200, PACK));
    expect((await fetchLanguagePack('https://s', 'fr'))?.texts['Continue']).toBe('Continuer');
    expect(languagePack('fr')).toEqual({ Continue: 'Continuer' });
    expect(regionsIn('fr')).toEqual({ NG: 'Nigéria' });
    resetLanguagePacksForTests();
    expect(heldPack('fr')?.version).toBe('v1');
  });

  it('revalidates with the held version and keeps the pack on a 304', async () => {
    fetchMock.mockResolvedValueOnce(response(200, PACK));
    await fetchLanguagePack('https://s', 'fr');
    fetchMock.mockResolvedValueOnce(response(304));
    expect((await fetchLanguagePack('https://s', 'fr'))?.version).toBe('v1');
    expect(fetchMock.mock.calls[1][1].headers).toEqual({ 'If-None-Match': '"v1"' });
  });

  it('keeps what it holds when the network fails, and holds nothing otherwise', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    expect(await fetchLanguagePack('https://s', 'de')).toBeNull();
    disk.set('toden-i18n-fr.json', PACK);
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    expect((await fetchLanguagePack('https://s', 'fr'))?.version).toBe('v1');
  });

  it('refuses a body that is not this language’s pack', async () => {
    expect(parsePack({ ...PACK, code: 'de' }, 'fr')).toBeNull();
    expect(parsePack({ ...PACK, texts: { Continue: 3 } }, 'fr')).toBeNull();
    fetchMock.mockResolvedValueOnce(response(200, { nope: true }));
    expect(await fetchLanguagePack('https://s', 'fr')).toBeNull();
  });

  it('never fetches English, whose words are the defaults', async () => {
    expect(await fetchLanguagePack('https://s', 'en')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
