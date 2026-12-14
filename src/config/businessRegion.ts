// ---------------------------------------------------------------------------
// The registry region's answers, for the countries that file companies per
// state or region (GET /business/regions lists them).
//
// Besides a listed region the applicant can answer "My state or region isn't
// listed" (the select's last option). That is the typed-in path: the full
// form, no register check, and the submission says `regionNotListed: true`
// instead of a `subdivisionCode`, so Core skips the register and lets the
// workflow's not-found rule decide. A listed region chosen afterwards clears
// it. The submission carries exactly one of the two, and neither where the
// country has no regions.
//
// A federal register sits in the list beside the provinces (a code ending in
// `-FD`, Canada's "Canada Federal Companies"); the field names it under the
// select, since a federally incorporated company is in neither its province
// nor "not listed".
//
// Mirrors the web SDK's lib/business-region.ts and the Flutter SDK's
// config/business_region.dart. Change all three together.
// ---------------------------------------------------------------------------

export type BusinessRegion = { code: string; name: string };

/** The select's value for "My state or region isn't listed". Never a region
 *  code (those are ISO 3166-2, `XX-YY`), and never sent. */
export const REGION_NOT_LISTED = 'region-not-listed';

type RegionAnswer = { subdivisionCode: string; regionNotListed: boolean };

/** The federal register in the list, if it has one: the region whose code
 *  ends in `-FD`. */
export function federalRegion(regions: readonly BusinessRegion[]): BusinessRegion | null {
  return regions.find((r) => r.code.trim().toUpperCase().endsWith('-FD')) ?? null;
}

/** What the region select shows as chosen. */
export function regionFieldValue(answer: RegionAnswer): string {
  return answer.regionNotListed ? REGION_NOT_LISTED : answer.subdivisionCode;
}

/** Whether the region question is answered: no regions to ask about, a
 *  listed region, or "isn't listed". */
export function regionAnswered(regions: readonly BusinessRegion[], answer: RegionAnswer): boolean {
  return regions.length === 0 || answer.regionNotListed || answer.subdivisionCode.trim() !== '';
}

/** The state a select value leaves; '' clears both (a country change). */
export function regionChange(value: string): RegionAnswer {
  return value === REGION_NOT_LISTED
    ? { subdivisionCode: '', regionNotListed: true }
    : { subdivisionCode: value, regionNotListed: false };
}

/** The submission's region: the chosen region, or "isn't listed", or nothing. */
export function regionSubmission(
  answer: RegionAnswer,
): { subdivisionCode: string } | { regionNotListed: true } | Record<string, never> {
  if (answer.regionNotListed) return { regionNotListed: true };
  const code = answer.subdivisionCode.trim();
  return code ? { subdivisionCode: code } : {};
}
