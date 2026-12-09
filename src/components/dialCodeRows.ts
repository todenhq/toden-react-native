import { groupCountriesByRegion, pinGeoRow } from '../config/regions';
import type { DialCodeOption } from './DialCodePicker';

// ---------------------------------------------------------------------------
// What the country sheet lists, as data. Extracted from DialCodePicker
// (200-line rule) so the FlatList only renders: the search, the pinned geo
// row and the optional REGION grouping all decide here, and a unit test reads
// the result without mounting a sheet. Grouping is what the address-scope
// country control asks for (user decision 2026-09-06): its sheet reads like
// the web's region menu and the country-select step — a continent header,
// then its countries A–Z — rather than one 240-row alphabet. Mirrors
// Flutter's dial_code_rows.dart.
// ---------------------------------------------------------------------------

export type DialCodeItem =
  | { kind: 'row'; option: DialCodeOption }
  | { kind: 'header'; region: string };

/**
 * Match the name, the ISO code, or the dial code with or without its '+',
 * because people search for "+234", "234" and "Nigeria" in equal measure.
 */
export function filterDialCodeOptions(options: DialCodeOption[], query: string): DialCodeOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return options;
  const bare = q.replace(/^\+/, '');
  return options.filter(
    (o) =>
      o.name.toLowerCase().includes(q) ||
      o.code.toLowerCase() === q ||
      (o.dialCode != null && o.dialCode.replace(/^\+/, '').startsWith(bare)),
  );
}

/**
 * The sheet's items over the ALREADY-FILTERED options: the `suggested`
 * countries first, in their order (the ID's likely countries,
 * lib/id-country-suggestions.ts; user decision 2026-12-08), then the current
 * answer when `selectedCountry` asks for it pinned (the country summary row's
 * "Selected"), then where they appear to be (lifted out of the alphabet,
 * still subject to the search), then the rest — flat in the given order, or
 * under region headers when `grouped`. A pinned country is not repeated
 * below. Region groups are sorted by the names in the flow's `language`.
 */
export function buildDialCodeItems(
  visible: DialCodeOption[],
  geoCountry: string | null | undefined,
  grouped: boolean,
  selectedCountry?: string | null,
  language = 'en',
  suggestedCountries: readonly string[] = [],
): {
  suggested: DialCodeOption[];
  geo: DialCodeOption | null;
  selected: DialCodeOption | null;
  items: DialCodeItem[];
} {
  const byCode = new Map(visible.map((o) => [o.code.toUpperCase(), o]));
  const suggested = suggestedCountries
    .map((code) => byCode.get(code.toUpperCase()))
    .filter((o): o is DialCodeOption => o != null);
  const remaining = visible.filter((o) => !suggested.includes(o));
  const own = pinGeoRow(remaining, selectedCountry, (o) => o.code);
  const pinnedGeo = pinGeoRow(own.rest, geoCountry, (o) => o.code);
  const selected = own.pinned;
  const geo = pinnedGeo.pinned;
  const rest = pinnedGeo.rest;
  const items: DialCodeItem[] = suggested.map((option) => ({ kind: 'row', option }));
  if (selected) items.push({ kind: 'row', option: selected });
  if (geo) items.push({ kind: 'row', option: geo });
  if (!grouped) {
    for (const option of rest) items.push({ kind: 'row', option });
    return { suggested, geo, selected, items };
  }
  const restByCode = new Map(rest.map((o) => [o.code.toUpperCase(), o]));
  for (const group of groupCountriesByRegion(rest.map((o) => o.code), language)) {
    items.push({ kind: 'header', region: group.region });
    for (const entry of group.countries) {
      const option = restByCode.get(entry.code);
      if (option) items.push({ kind: 'row', option });
    }
  }
  return { suggested, geo, selected, items };
}

export function dialCodeItemKey(item: DialCodeItem): string {
  return item.kind === 'header' ? `region:${item.region}` : item.option.code;
}
