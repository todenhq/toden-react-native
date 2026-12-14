import { readFileSync } from 'fs';
import { join } from 'path';

import {
  REGION_NOT_LISTED,
  federalRegion,
  regionAnswered,
  regionFieldValue,
} from '../config/businessRegion';
import { businessSubmission } from '../store/derive';
import { createVerificationStore } from '../store/verificationStore';
import { BUSINESS_FIXED_TEXTS } from '../i18n/fixed/business';
import type { ResolvedVerificationConfig } from '../types/config';

// ─── "My state or region isn't listed", and the federal register note ────────
//
// The region select's last option opens the typed-in form (the `manual`
// check, no register asked on Continue) and the submission says
// `regionNotListed: true` with no `subdivisionCode`; a listed region sends
// `subdivisionCode` instead, and neither is sent without regions. A listed
// region or going back to the search clears it. A region whose code ends in
// `-FD` is named under the select. The same cases run in the web
// (lib/business-region.test.tsx) and Flutter
// (test/business_region_not_listed_test.dart) SDKs.

jest.useFakeTimers();

const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');
const CA = [
  { code: 'CA-ON', name: 'Ontario' },
  { code: 'CA-FD', name: 'Canada Federal Companies' },
];

function businessStore(environment?: string) {
  const store = createVerificationStore({
    apiKey: 'pk_test_x',
    country: 'NG',
    metadata: {},
    subjectType: 'business',
    business: { country: 'CA' },
  } as unknown as ResolvedVerificationConfig);
  const businessSelect = jest.fn(async () => ({ checked: true, found: true, charged: true }));
  store.setState((s) => ({
    api: { ...s.api, businessSelect },
    sessionId: 'hs_1',
    serverConfig: { ...s.serverConfig, environment } as never,
  }));
  return { store, businessSelect };
}

describe("choosing \"isn't listed\"", () => {
  it('opens the typed-in form, pinned not found, and Continue asks no register', async () => {
    const { store, businessSelect } = businessStore();
    store.getState().setBusinessRegion('CA-ON');
    store.getState().setBusinessRegion(REGION_NOT_LISTED);
    const s = store.getState();
    expect(s.businessCheck.status).toBe('manual');
    expect(s.business.regionNotListed).toBe(true);
    expect(s.business.subdivisionCode).toBe('');
    expect(s.business.sandboxOutcome).toBe('not_found');
    expect(regionFieldValue(s.business)).toBe(REGION_NOT_LISTED);
    expect(regionAnswered(CA, s.business)).toBe(true);
    store.getState().setBusinessField('registrationNumber', '123456');
    await expect(store.getState().checkBusiness()).resolves.toEqual({ canContinue: true, company: null });
    expect(businessSelect).not.toHaveBeenCalled();
  });

  it('sends regionNotListed and no subdivisionCode', () => {
    const { store } = businessStore();
    store.getState().setBusinessRegion(REGION_NOT_LISTED);
    store.getState().setBusinessField('registrationNumber', '123456');
    const payload = businessSubmission(store.getState()).payload;
    expect(payload.regionNotListed).toBe(true);
    expect(payload).not.toHaveProperty('subdivisionCode');
  });

  it('a listed region chosen afterwards clears it and is sent instead', () => {
    const { store } = businessStore();
    store.getState().setBusinessRegion(REGION_NOT_LISTED);
    store.getState().setBusinessRegion('CA-ON');
    const s = store.getState();
    expect(s.business.regionNotListed).toBe(false);
    expect(s.business.subdivisionCode).toBe('CA-ON');
    // Still the typed-in form: only the region answer changed.
    expect(s.businessCheck.status).toBe('manual');
    const payload = businessSubmission(s).payload;
    expect(payload.subdivisionCode).toBe('CA-ON');
    expect(payload).not.toHaveProperty('regionNotListed');
  });

  it('back to the search clears it', () => {
    const { store } = businessStore();
    store.getState().setBusinessRegion(REGION_NOT_LISTED);
    store.getState().setBusinessManualEntry(false);
    const s = store.getState();
    expect(s.business.regionNotListed).toBe(false);
    expect(s.businessCheck.status).toBe('idle');
    expect(regionAnswered(CA, s.business)).toBe(false);
  });

  it('a country change clears both, and nothing is sent without regions', () => {
    const { store } = businessStore();
    store.getState().setBusinessRegion('CA-ON');
    store.getState().setBusinessRegion('');
    const payload = businessSubmission(store.getState()).payload;
    expect(payload).not.toHaveProperty('subdivisionCode');
    expect(payload).not.toHaveProperty('regionNotListed');
    expect(regionAnswered([], store.getState().business)).toBe(true);
  });
});

describe('the region field', () => {
  const field = read('screens/BusinessRegionField.tsx');

  it('offers "isn\'t listed" last, set apart, and writes through the store', () => {
    expect(field).toMatch(
      /\.\.\.regions\.map\(\(r\) => \(\{ value: r\.code, label: r\.name \}\)\),\s*\{ value: REGION_NOT_LISTED, label: t\('business\.search\.regionNotListed'\), footer: true \},\s*\]/,
    );
    expect(field).toContain('onChange={(value) => store.getState().setBusinessRegion(value)}');
    // The select keeps a set-apart option offered whatever the search.
    const select = read('components/UiSelect.tsx');
    expect(select).toContain('options.filter((o) => o.footer ||');
    expect(select).toContain('option.footer && i > 0');
  });

  it('names the federal register only when the list has one', () => {
    expect(federalRegion(CA)).toEqual({ code: 'CA-FD', name: 'Canada Federal Companies' });
    expect(federalRegion([{ code: 'US-DE', name: 'Delaware' }])).toBeNull();
    expect(federalRegion([])).toBeNull();
    expect(field).toContain("t('business.search.regionFederalHint', { name: federal.name })");
  });

  it('reads its texts in English', () => {
    expect(BUSINESS_FIXED_TEXTS['business.search.regionNotListed']).toBe("My state or region isn't listed");
    expect(BUSINESS_FIXED_TEXTS['business.search.regionFederalHint']).toBe('Federally incorporated? Choose {name}.');
  });

  it('the step holds Continue until the region is answered, and a country change clears it', () => {
    const step = read('screens/BusinessDetailsStep.tsx');
    expect(step).toContain('regionMissing: !regionAnswered(regions, business),');
    expect(step).toMatch(/set\('country', code\);[\s\S]*store\.getState\(\)\.setBusinessRegion\(''\)/);
  });
});
