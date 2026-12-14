// ---------------------------------------------------------------------------
// The company type picker.
//
// The server keeps a free catalogue of each register country's company types,
// in their own local names (`GET /business/company-types?country=XX`). Where
// the country has some, the details screen's company type is a choice of them
// plus "Other", which opens a text box; where it has none (or the catalogue
// cannot be reached), the field stays the text box it always was. The labels
// are shown and sent exactly as served, never translated. Whether the field is
// required is unchanged: the workflow and a register gap decide that.
//
// Mirrors the web SDK's lib/company-types.ts and the Flutter SDK's
// config/company_types.dart. Change all three together.
// ---------------------------------------------------------------------------

/** The "Other" option's value: no served label can be this. */
export const COMPANY_TYPE_OTHER = '\u0000other';

/** The served list: strings only, trimmed, non-empty, each once. Anything
 *  else (a missing or malformed answer) is an empty list. */
export function parseCompanyTypes(body: unknown): string[] {
  if (!body || typeof body !== 'object') return [];
  const served = (body as { companyTypes?: unknown }).companyTypes;
  if (!Array.isArray(served)) return [];
  const labels = served
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim())
    .filter((v) => v !== '');
  return [...new Set(labels)];
}

/** The register country the catalogue is asked about: the ISO-2 code, never
 *  a region (CA-BC asks for CA). Empty when there is none. */
export function companyTypesCountry(country: string | null | undefined): string {
  const code = (country ?? '').trim().split('-')[0]!.toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : '';
}

// One answer per country for the life of the app: the catalogue does not
// change while somebody fills in a form. Only a non-empty list is kept. A
// failed read, or an empty one (a body that is not the list, such as an
// error the API client did not throw on), is forgotten once it settles, so
// the next screen asks again. A read still in flight is shared, so screens
// mounting together ask once.
const cache = new Map<string, Promise<string[]>>();

/** The country's company types, read once per country; [] on any error. */
export function loadCompanyTypes(fetchTypes: (country: string) => Promise<unknown>, country: string): Promise<string[]> {
  const code = companyTypesCountry(country);
  if (!code) return Promise.resolve([]);
  const known = cache.get(code);
  if (known) return known;
  const pending: Promise<string[]> = Promise.resolve()
    .then(() => fetchTypes(code))
    .then(parseCompanyTypes)
    .catch(() => [] as string[])
    .then((types) => {
      if (types.length === 0 && cache.get(code) === pending) cache.delete(code);
      return types;
    });
  cache.set(code, pending);
  return pending;
}

/** Forget every country's answer (tests). */
export function clearCompanyTypesCache(): void {
  cache.clear();
}

/** The listed type a value names, compared without case, or null. */
export function listedCompanyType(value: string, types: readonly string[]): string | null {
  const wanted = value.trim().toLowerCase();
  if (wanted === '') return null;
  return types.find((type) => type.toLowerCase() === wanted) ?? null;
}

/**
 * Which option the picker shows: "Other" once chosen, else the listed type
 * the value names, else "Other" for a value no type matches (typed before, or
 * the register's own wording), else nothing.
 */
export function companyTypeSelection(value: string, types: readonly string[], otherChosen: boolean): string | null {
  if (otherChosen) return COMPANY_TYPE_OTHER;
  const listed = listedCompanyType(value, types);
  if (listed !== null) return listed;
  return value.trim() !== '' ? COMPANY_TYPE_OTHER : null;
}

/**
 * The company type after an option is chosen. A listed type is stored as its
 * exact label. "Other" keeps text that names no listed type (it is already
 * the applicant's own) and otherwise starts empty, for them to type.
 */
export function companyTypeAfterPick(
  option: string,
  current: string,
  types: readonly string[],
): { value: string; other: boolean } {
  if (option !== COMPANY_TYPE_OTHER) return { value: option, other: false };
  return { value: listedCompanyType(current, types) === null ? current : '', other: true };
}
