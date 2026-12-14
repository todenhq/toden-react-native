import { readFileSync } from 'fs';
import { join } from 'path';

import {
  getStepLog,
  recordCountryChoice,
  recordIdTypeChoice,
  recordJourneyEvent,
  recordLanguageChange,
  recordStep,
  resetStepLog,
} from '../lib/step-log';
import { restoreAttemptProgress } from '../store/session';
import { createVerificationStore } from '../store/verificationStore';
import type { IdType, ResolvedVerificationConfig } from '../types/config';

// ─── The applicant choosing and changing their ID's country and ID type ─────
//
// On the journey (user request 2026-12-01), in the shape shared with kyc-core
// and the other SDKs: `country_selected` CC, `country_changed` AA>BB,
// `id_type_selected` CC:idType, `id_type_changed` AA:from>BB:to.

jest.useFakeTimers();

const at = (ms: number) => new Date(Date.UTC(2026, 11, 1, 9, 0, 0) + ms);
const events = () => (getStepLog()?.events ?? []).map((e) => [e.code, e.detail]);
const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

const makeStore = () =>
  createVerificationStore({
    apiKey: 'pk_test_x',
    country: 'NG',
    countries: [{ country: 'NG' }, { country: 'KE' }, { country: 'GH' }],
    metadata: {},
  } as unknown as ResolvedVerificationConfig);

beforeEach(() => resetStepLog());

describe('the country choice', () => {
  it('is selected when none was in place, and changed (from>to) when it replaces one', () => {
    recordStep('country-select');
    recordCountryChoice(null, 'NG', at(0));
    recordCountryChoice('NG', 'ke', at(1));
    expect(events()).toEqual([
      ['country_selected', 'NG'],
      ['country_changed', 'NG>KE'],
    ]);
    expect(getStepLog()?.events?.[0]?.step).toBe('country-select');
  });

  it('records nothing for the same country again', () => {
    recordCountryChoice('NG', 'NG', at(0));
    recordCountryChoice('ng', 'NG', at(1));
    expect(getStepLog()).toBeNull();
  });

  it('keeps only a detail of the fixed shape, so nothing but a country code can ride on it', () => {
    recordJourneyEvent('country_selected', 'Nigeria', at(0));
    recordJourneyEvent('country_changed', 'NG>Kenya', at(1));
    recordJourneyEvent('id_type_selected', 'NG:Passport 123', at(2));
    recordJourneyEvent('id_type_changed', 'NG:nin', at(3));
    recordJourneyEvent('country_selected', undefined, at(4));
    expect(getStepLog()).toBeNull();
  });
});

describe('the ID choice', () => {
  it('is selected for the first pick, changed for another, and nothing for the same again', () => {
    recordStep('id-type');
    recordIdTypeChoice(0, { country: 'NG', idType: 'nin' }, null, at(0));
    recordIdTypeChoice(0, { country: 'NG', idType: 'drivers-license' }, { country: 'NG', idType: 'nin' }, at(1));
    recordIdTypeChoice(0, { country: 'NG', idType: 'drivers-license' }, { country: 'NG', idType: 'drivers-license' }, at(2));
    expect(events()).toEqual([
      ['id_type_selected', 'NG:nin'],
      ['id_type_changed', 'NG:nin>NG:drivers-license'],
    ]);
  });

  it('counts the pick made before a country change as the "from", though the change cleared it', () => {
    recordIdTypeChoice(0, { country: 'NG', idType: 'passport' }, null, at(0));
    recordCountryChoice('NG', 'KE', at(1));
    recordIdTypeChoice(0, { country: 'KE', idType: 'national-id' }, null, at(2));
    expect(events()).toEqual([
      ['id_type_selected', 'NG:passport'],
      ['country_changed', 'NG>KE'],
      ['id_type_changed', 'NG:passport>KE:national-id'],
    ]);
  });

  it('keeps the ID as is across "Switch to {country}": picking it again there is no change', () => {
    recordIdTypeChoice(0, { country: 'NG', idType: 'passport' }, null, at(0));
    recordCountryChoice('NG', 'GH', at(1));
    recordIdTypeChoice(0, { country: 'GH', idType: 'passport' }, { country: 'GH', idType: 'passport' }, at(2));
    expect(events()).toEqual([
      ['id_type_selected', 'NG:passport'],
      ['country_changed', 'NG>GH'],
    ]);
  });

  it('gives each multi-ID check its own pick, never a change between checks', () => {
    recordStep('id-type');
    recordIdTypeChoice(0, { country: 'NG', idType: 'nin' }, null, at(0));
    recordStep('id-type', 2);
    recordIdTypeChoice(1, { country: 'NG', idType: 'bvn' }, null, at(1));
    recordIdTypeChoice(1, { country: 'NG', idType: 'passport' }, { country: 'NG', idType: 'bvn' }, at(2));
    recordIdTypeChoice(0, { country: 'NG', idType: 'vnin' }, { country: 'NG', idType: 'nin' }, at(3));
    expect(events()).toEqual([
      ['id_type_selected', 'NG:nin'],
      ['id_type_selected', 'NG:bvn'],
      ['id_type_changed', 'NG:bvn>NG:passport'],
      ['id_type_changed', 'NG:nin>NG:vnin'],
    ]);
  });

  it('forgets the picks with the rest of the journey when a session starts', () => {
    recordIdTypeChoice(0, { country: 'NG', idType: 'nin' }, null, at(0));
    resetStepLog();
    recordIdTypeChoice(0, { country: 'NG', idType: 'bvn' }, null, at(5000));
    expect(events()).toEqual([['id_type_selected', 'NG:bvn']]);
  });
});

describe('what is not the applicant choosing', () => {
  it('records nothing from the store: a guessed country, a restored run, a set ID or a switch', () => {
    const store = makeStore();
    store.getState().setCountryAuto('KE');
    restoreAttemptProgress(store, { step: 'id-type', data: { selectedCountry: 'NG', selectedIdType: 'passport' } });
    store.getState().setCountry('GH');
    store.getState().setIdType('passport' as IdType);
    store.getState().switchDocumentCountry('NG', 'passport');
    expect(getStepLog()?.events ?? []).toEqual([]);
  });

  it('records a change from the restored selection once the applicant picks another', () => {
    const store = makeStore();
    restoreAttemptProgress(store, { step: 'id-type', data: { selectedCountry: 'NG', selectedIdType: 'passport' } });
    const s = store.getState();
    recordIdTypeChoice(0, { country: 'NG', idType: 'nin' }, { country: 'NG', idType: s.selectedIdType! });
    expect(events()).toEqual([['id_type_changed', 'NG:passport>NG:nin']]);
  });

  it('records the ID only from a tap on the picker', () => {
    const step = read('screens/IdTypeStep.tsx');
    expect(step.match(/recordIdTypeChoice\(/g)).toHaveLength(1);
    expect(step).toMatch(/const pick = \(key: IdType\)[\s\S]*?recordIdTypeChoice\(plan\?\.index \?\? 0[\s\S]*?setIdType\(key\)/);
  });

  it('records the country field only on a pick, never for the country it opens on', () => {
    // It opens on the person's own country when the app or their phone names
    // it (user decision 2026-12-08): that is not their pick, so not recorded.
    const field = read('screens/IdCountryField.tsx');
    const effect = field.slice(field.indexOf('useEffect('), field.indexOf('return ('));
    expect(effect).toContain('setCountryAuto');
    expect(effect).not.toContain('recordCountryChoice');
    expect(field).toMatch(/export function pickIdCountry[\s\S]*?recordCountryChoice\(store\.getState\(\)\.selectedCountry, code\);\s*store\.getState\(\)\.setCountry\(code\)/);
    expect(field).toMatch(/onPick=\{\(code\) => pickIdCountry\(store, code\)\}/);
  });

  it('records the country step pick, the document-country hint path included', () => {
    const step = read('screens/CountrySelectStep.tsx');
    expect(step).toMatch(/recordCountryChoice\(store\.getState\(\)\.selectedCountry, country\);\s*store\.getState\(\)\.setCountry\(country\)/);
  });

  it('records "Switch to {country}" as a country change, once the switch took', () => {
    const step = read('screens/DocumentCaptureStep.tsx');
    expect(step).toMatch(
      /switchDocumentCountry\(switchCountry, selectedIdType\);\s*if \(store\.getState\(\)\.selectedCountry !== switchCountry\) return;[\s\S]{0,120}recordCountryChoice\(from, switchCountry\)/,
    );
  });
});

describe('the language choice', () => {
  it('is recorded from the language shown to the one picked, and not for the same one', () => {
    recordStep('welcome');
    recordLanguageChange('en', 'fr', at(0));
    recordLanguageChange('fr', 'fr', at(1));
    recordLanguageChange('fr', 'pt-BR', at(2));
    expect(events()).toEqual([
      ['language_changed', 'en>fr'],
      ['language_changed', 'fr>pt-BR'],
    ]);
  });

  it('is recorded where the language is picked', () => {
    expect(read('components/LanguagePicker.tsx')).toContain('recordLanguageChange(code, next);');
  });
});
