import {
  COMPANY_TYPE_OTHER,
  clearCompanyTypesCache,
  companyTypeAfterPick,
  companyTypeSelection,
  companyTypesCountry,
  listedCompanyType,
  loadCompanyTypes,
  parseCompanyTypes,
} from '../config/companyTypes';
import { companyInfoFieldModes } from '../config/business';
import { businessDetailsValid } from '../config/businessDetailsValidity';
import { detailsRequirementsForCheck } from '../config/businessRegisterGap';
import { ENGLISH_TEXTS } from '../i18n/english';
import type { BusinessState } from '../store/state';
import type { WorkflowBusinessConfig } from '../types/business';

// ─── The company type picker ─────────────────────────────────────────────────
//
// Where the register country has company types, the company type is a choice
// of them (exact labels, never translated) plus "Other" with a text box.
// The same cases run in the web (lib/company-types.test.ts) and Flutter
// (test/company_types_test.dart) SDKs.

const CANADA = ['Incorporated / Incorporée (Inc.)', 'Limited (Ltd.)', 'Limitée (Ltée)', 'Corporation (Corp.)'];

describe('parseCompanyTypes', () => {
  it('keeps strings only, trimmed, non-empty, each once', () => {
    expect(parseCompanyTypes({ companyTypes: CANADA })).toEqual(CANADA);
    expect(
      parseCompanyTypes({ companyTypes: ['  Limited (Ltd.) ', 'Limited (Ltd.)', '', '   ', 7, null, { a: 1 }, 'SARL'] }),
    ).toEqual(['Limited (Ltd.)', 'SARL']);
  });

  it('is empty for anything else', () => {
    for (const body of [null, undefined, 'x', [], {}, { companyTypes: null }, { companyTypes: 'SARL' }, { companyTypes: {} }]) {
      expect(parseCompanyTypes(body)).toEqual([]);
    }
  });
});

describe('companyTypesCountry', () => {
  it('asks about the ISO-2 country, never a region', () => {
    expect(companyTypesCountry('CA')).toBe('CA');
    expect(companyTypesCountry('ca-bc')).toBe('CA');
    expect(companyTypesCountry('')).toBe('');
    expect(companyTypesCountry(null)).toBe('');
    expect(companyTypesCountry('CAN')).toBe('');
  });
});

describe('loadCompanyTypes', () => {
  beforeEach(() => clearCompanyTypesCache());

  it('reads each country once', async () => {
    const fetchTypes = jest.fn(async () => ({ companyTypes: CANADA }));
    await expect(loadCompanyTypes(fetchTypes, 'CA')).resolves.toEqual(CANADA);
    await expect(loadCompanyTypes(fetchTypes, 'CA-BC')).resolves.toEqual(CANADA);
    expect(fetchTypes).toHaveBeenCalledTimes(1);
    expect(fetchTypes).toHaveBeenCalledWith('CA');
  });

  it('answers empty on an error, and asks again next time', async () => {
    const fetchTypes = jest.fn(async () => {
      throw new Error('offline');
    });
    await expect(loadCompanyTypes(fetchTypes, 'CI')).resolves.toEqual([]);
    await expect(loadCompanyTypes(fetchTypes, 'CI')).resolves.toEqual([]);
    expect(fetchTypes).toHaveBeenCalledTimes(2);
  });

  it('does not keep an empty answer, and asks again next time', async () => {
    const fetchTypes = jest.fn(async () => ({ companyTypes: [] as string[] }));
    await expect(loadCompanyTypes(fetchTypes, 'CI')).resolves.toEqual([]);
    await expect(loadCompanyTypes(fetchTypes, 'CI')).resolves.toEqual([]);
    expect(fetchTypes).toHaveBeenCalledTimes(2);
  });

  it('does not keep a body that is not the list (an error the client did not throw on)', async () => {
    const fetchTypes = jest.fn(async (): Promise<unknown> => ({ error: 'not_found', message: 'Not found' }));
    await expect(loadCompanyTypes(fetchTypes, 'CA')).resolves.toEqual([]);
    fetchTypes.mockImplementation(async () => ({ companyTypes: CANADA }));
    await expect(loadCompanyTypes(fetchTypes, 'CA')).resolves.toEqual(CANADA);
    await expect(loadCompanyTypes(fetchTypes, 'CA')).resolves.toEqual(CANADA);
    expect(fetchTypes).toHaveBeenCalledTimes(2);
  });

  it('shares a read still in flight, empty or not', async () => {
    const fetchTypes = jest.fn(async () => ({ companyTypes: [] as string[] }));
    const first = loadCompanyTypes(fetchTypes, 'CI');
    const second = loadCompanyTypes(fetchTypes, 'CI');
    await expect(Promise.all([first, second])).resolves.toEqual([[], []]);
    expect(fetchTypes).toHaveBeenCalledTimes(1);
  });

  it('asks nothing without a country', async () => {
    const fetchTypes = jest.fn(async () => ({ companyTypes: CANADA }));
    await expect(loadCompanyTypes(fetchTypes, '')).resolves.toEqual([]);
    expect(fetchTypes).not.toHaveBeenCalled();
  });
});

describe('the picker', () => {
  it('selects the listed type a value names, without case', () => {
    expect(companyTypeSelection('Limited (Ltd.)', CANADA, false)).toBe('Limited (Ltd.)');
    expect(companyTypeSelection('LIMITED (LTD.)', CANADA, false)).toBe('Limited (Ltd.)');
    expect(listedCompanyType(' limitée (ltée) ', CANADA)).toBe('Limitée (Ltée)');
  });

  it('reads a value no type matches as Other with its text', () => {
    expect(companyTypeSelection('PRIVATE COMPANY LIMITED BY SHARES', CANADA, false)).toBe(COMPANY_TYPE_OTHER);
  });

  it('selects nothing for an empty value, and Other once chosen', () => {
    expect(companyTypeSelection('', CANADA, false)).toBeNull();
    expect(companyTypeSelection('', CANADA, true)).toBe(COMPANY_TYPE_OTHER);
    expect(companyTypeSelection('Limited (Ltd.)', CANADA, true)).toBe(COMPANY_TYPE_OTHER);
  });

  it('stores the exact label of a chosen type', () => {
    expect(companyTypeAfterPick('Corporation (Corp.)', '', CANADA)).toEqual({ value: 'Corporation (Corp.)', other: false });
    // From Other back to a listed type replaces the typed text.
    expect(companyTypeAfterPick('Limited (Ltd.)', 'My own words', CANADA)).toEqual({ value: 'Limited (Ltd.)', other: false });
  });

  it('opens Other empty after a listed type, and keeps text of their own', () => {
    expect(companyTypeAfterPick(COMPANY_TYPE_OTHER, 'Limited (Ltd.)', CANADA)).toEqual({ value: '', other: true });
    expect(companyTypeAfterPick(COMPANY_TYPE_OTHER, 'Partnership', CANADA)).toEqual({ value: 'Partnership', other: true });
  });

  it('has an English "Other type"', () => {
    expect(ENGLISH_TEXTS['business.companyInfo.companyType.other']).toBe('Other type');
  });
});

describe('required-ness', () => {
  const workflow = { country: 'CA', companyInfo: { companyType: 'required' } } as unknown as WorkflowBusinessConfig;
  const base = { modes: companyInfoFieldModes(workflow), nameRequired: false };
  const business = {
    country: 'CA',
    product: 'company',
    subdivisionCode: '',
    sandboxOutcome: '',
    registrationNumber: '123456',
    registrationName: 'Acme Inc.',
    contactEmail: '',
    address: '',
    email: '',
    phone: '',
    website: '',
    dateOfIncorporation: '',
    taxId: '',
    vatNumber: '',
    companyType: '',
    natureOfBusiness: '',
  } as BusinessState;
  const valid = (companyType: string, req = base): boolean =>
    businessDetailsValid({
      phase: 'details',
      business: { ...business, companyType },
      modes: req.modes,
      product: 'company',
      numberValid: true,
      nameRequired: req.nameRequired,
      showContactEmail: false,
    });

  it('a chosen type fills it; Other fills it only once text is typed', () => {
    expect(valid(companyTypeAfterPick('Limited (Ltd.)', '', CANADA).value)).toBe(true);
    expect(valid(companyTypeAfterPick(COMPANY_TYPE_OTHER, 'Limited (Ltd.)', CANADA).value)).toBe(false);
    expect(valid('Partnership')).toBe(true);
  });

  it('a register gap still requires it', () => {
    const optional = { ...base, modes: { ...base.modes, companyType: 'optional' as const } };
    const gap = detailsRequirementsForCheck(optional, {
      status: 'register_gap',
      registerGapRequiredFields: ['companyType'],
    });
    expect(valid('', optional)).toBe(true);
    expect(valid('', gap)).toBe(false);
    expect(valid(companyTypeAfterPick('Limitée (Ltée)', '', CANADA).value, gap)).toBe(true);
  });
});
