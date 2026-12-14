// ---------------------------------------------------------------------------
// The business check across a resumed session.
//
// The details screen and the submission depend on how the check settled: a
// register gap requires the fields the server named, and a company typed in by
// choice requires the fallback list and asks no register. Without this in the
// saved progress a session resumed past the details step forgot both, so the
// form asked the workflow's fields only and Core refused the submission with
// 422 `missing_company_info`.
//
// Only those two answers are saved, and only what rebuilds them: the status,
// the fields a gap asked for, and the number that was checked (so a press of
// Continue on the details step does not ask the register again). Never the
// register's company record or its key people: that is personal data, and the
// server holds it. A `found` or `not_found` answer is not saved; a resumed
// session asks again. The region and company type ride the saved business
// fields. A snapshot that does not read as one of the two restores nothing.
//
// Mirrors the web SDK's lib/business-check-resume.ts and the Flutter SDK's
// config/business_check_resume.dart. Change all three together.
// ---------------------------------------------------------------------------

import type { BusinessCheckState } from '../store/state';
import { registerGapRequiredFields, type RegisterGapField } from './businessRegisterGap';

/** What the progress snapshot carries under `data.businessCheck`. */
export interface SavedBusinessCheck {
  status: 'register_gap' | 'manual';
  registerGapRequiredFields?: RegisterGapField[];
  checkedNumber?: string;
}

type RestoredCheck = Pick<BusinessCheckState, 'status' | 'registerGapRequiredFields' | 'checkedNumber'>;

/** The check as the snapshot saves it, or undefined when there is nothing a
 *  resume needs to rebuild (no check at all included). */
export function businessCheckProgress(
  check: Pick<BusinessCheckState, 'status' | 'registerGapRequiredFields' | 'checkedNumber'> | null | undefined,
): SavedBusinessCheck | undefined {
  if (check?.status === 'manual') return { status: 'manual' };
  if (check?.status !== 'register_gap') return undefined;
  return {
    status: 'register_gap',
    ...(check.registerGapRequiredFields?.length
      ? { registerGapRequiredFields: [...check.registerGapRequiredFields] }
      : {}),
    ...(check.checkedNumber ? { checkedNumber: check.checkedNumber } : {}),
  };
}

/** The check a saved snapshot rebuilds, or null (nothing saved, or a shape
 *  this build cannot read). A gap's fields are read as a fresh answer is, so
 *  an unknown key is dropped and an empty list falls back. */
export function restoredBusinessCheck(saved: unknown): RestoredCheck | null {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return null;
  const s = saved as Record<string, unknown>;
  if (s['status'] === 'manual') {
    return { status: 'manual', registerGapRequiredFields: null, checkedNumber: null };
  }
  if (s['status'] !== 'register_gap') return null;
  return {
    status: 'register_gap',
    registerGapRequiredFields: registerGapRequiredFields({
      registerGap: { requiredFields: s['registerGapRequiredFields'] },
    }),
    checkedNumber: typeof s['checkedNumber'] === 'string' && s['checkedNumber'] ? s['checkedNumber'] : null,
  };
}
