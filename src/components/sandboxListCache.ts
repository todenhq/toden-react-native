// One list per API client and key for the tester's "Test data" pickers (test
// IDs, test contacts): the catalogue changes only with a server deploy, and
// going back and forth through a step asks again.
const lists = new WeakMap<object, Map<string, Promise<unknown[]>>>();

/**
 * The cached list for `api` and `key`, loading it once. A failed list (a 404
 * outside Sandbox and Development) offers nothing and is asked again next time.
 */
export function cachedSandboxList<T>(api: object, key: string, load: () => Promise<T[]>): Promise<T[]> {
  let byKey = lists.get(api);
  if (!byKey) {
    byKey = new Map();
    lists.set(api, byKey);
  }
  let list = byKey.get(key) as Promise<T[]> | undefined;
  if (!list) {
    const owner = byKey;
    list = load().catch(() => {
      owner.delete(key);
      return [];
    });
    byKey.set(key, list);
  }
  return list;
}
