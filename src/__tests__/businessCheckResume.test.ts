import { progressFromState, restoreAttemptProgress } from '../store/session';
import { createVerificationStore } from '../store/verificationStore';
import { EMPTY_BUSINESS_CHECK } from '../store/state';
import { businessCheckProgress, restoredBusinessCheck } from '../config/businessCheckResume';
import type { ResolvedVerificationConfig } from '../types/config';

// A session resumed past the business details step must rebuild how the check
// settled (a register gap, or a company typed in by choice) and the region
// answer, or the details screen asks the wrong fields and Core refuses the
// submission with 422 missing_company_info. Mirrors the web and Flutter tests.

jest.useFakeTimers();

function makeStore() {
  return createVerificationStore({
    apiKey: 'pk_test_x',
    country: 'NG',
    metadata: {},
  } as unknown as ResolvedVerificationConfig);
}

/** Save from one store, send through the server as JSON, restore on a fresh one. */
function resumed(setup: (store: ReturnType<typeof makeStore>) => void) {
  const saving = makeStore();
  setup(saving);
  const progress = JSON.parse(JSON.stringify(progressFromState(saving.getState())));
  const fresh = makeStore();
  restoreAttemptProgress(fresh, progress);
  return { progress, state: fresh.getState() };
}

describe('the business check across a resumed session', () => {
  it('saves a register gap with its fields and the checked number, never the record', () => {
    const { progress } = resumed((store) =>
      store.setState({
        businessCheck: {
          ...EMPTY_BUSINESS_CHECK,
          status: 'register_gap',
          checkedNumber: 'RC123',
          registerGapRequiredFields: ['registrationName', 'taxId'],
        },
      }),
    );
    expect(progress.data.businessCheck).toEqual({
      status: 'register_gap',
      registerGapRequiredFields: ['registrationName', 'taxId'],
      checkedNumber: 'RC123',
    });
  });

  it('saves nothing for a found company: its record and key people stay on the server', () => {
    expect(
      businessCheckProgress({ ...EMPTY_BUSINESS_CHECK, status: 'found', checkedNumber: 'RC1' }),
    ).toBeUndefined();
    expect(businessCheckProgress(EMPTY_BUSINESS_CHECK)).toBeUndefined();
  });

  it('rebuilds a register gap and its required fields', () => {
    const { state } = resumed((store) =>
      store.setState({
        currentStep: 'business-documents',
        businessCheck: {
          ...EMPTY_BUSINESS_CHECK,
          status: 'register_gap',
          checkedNumber: 'RC123',
          registerGapRequiredFields: ['registrationName', 'dateOfIncorporation', 'taxId'],
        },
      }),
    );
    expect(state.businessCheck.status).toBe('register_gap');
    expect(state.businessCheck.registerGapRequiredFields).toEqual(['registrationName', 'dateOfIncorporation', 'taxId']);
    expect(state.businessCheck.checkedNumber).toBe('RC123');
    expect(state.businessCheck.company).toBeNull();
  });

  it('rebuilds a company typed in by choice with its region not listed', () => {
    const { state } = resumed((store) => {
      store.getState().setBusinessManualEntry(true);
      store.getState().setBusinessRegion('region-not-listed');
      store.getState().setBusinessField('companyType', 'Sole proprietorship');
    });
    expect(state.businessCheck.status).toBe('manual');
    expect(state.business.regionNotListed).toBe(true);
    expect(state.business.subdivisionCode).toBe('');
    expect(state.business.companyType).toBe('Sole proprietorship');
  });

  it('rebuilds the chosen region on the typed-in path', () => {
    const { state } = resumed((store) => {
      store.getState().setBusinessManualEntry(true);
      store.getState().setBusinessRegion('US-DE');
    });
    expect(state.businessCheck.status).toBe('manual');
    expect(state.business.subdivisionCode).toBe('US-DE');
    expect(state.business.regionNotListed).toBe(false);
  });

  it('restores an older snapshot without the check as before', () => {
    const store = makeStore();
    restoreAttemptProgress(store, {
      step: 'business-documents',
      data: { business: { registrationNumber: 'RC9', address: '1 Road' } },
    });
    const s = store.getState();
    expect(s.businessCheck).toEqual(EMPTY_BUSINESS_CHECK);
    expect(s.business.registrationNumber).toBe('RC9');
    expect(s.business.regionNotListed).toBe(false);
  });

  it('reads an unreadable saved check as nothing, and a gap with no usable fields as the fallback', () => {
    expect(restoredBusinessCheck('register_gap')).toBeNull();
    expect(restoredBusinessCheck({ status: 'found' })).toBeNull();
    expect(restoredBusinessCheck({ status: 'register_gap', registerGapRequiredFields: ['nope'] })).toEqual({
      status: 'register_gap',
      registerGapRequiredFields: ['registrationName', 'address', 'dateOfIncorporation', 'companyType'],
      checkedNumber: null,
    });
  });
});
