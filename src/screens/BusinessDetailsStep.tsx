import React, { useMemo, useState } from 'react';
import { View } from 'react-native';

import { spacing } from '../config/theme';
import { useFlowState, useVerificationConfig, useVerificationStore } from '../components/runtime';
import { UiButton } from '../components/UiButton';
import { useText } from '../i18n/useText';
import { useFlowLanguage } from '../i18n/useFlowLanguage';
import { BusinessRegistryPickers } from './BusinessRegistryPickers';
import { BusinessSearch } from './BusinessSearch';
import { BusinessPickedSection } from './BusinessPickedSection';
import { BusinessDetailsFields } from './BusinessDetailsFields';
import { BusinessCheckPanel } from './BusinessCheckPanel';
import { useBusinessRegions } from './BusinessRegionField';
import { businessPickView, nameSearchOffered, pickedBusinessName } from '../config/businessSearch';
import { BusinessNumberEntry } from './BusinessNumberEntry';
import {
  businessCountriesFor,
  businessProductsForCountry,
  companyInfoFieldModes,
  getBusinessProductDef,
  keyPeopleNeedsContactEmail,
} from '../config/business';
import { registrationNumberHint } from '../config/registrationHint';
import { registerPrefillPatch } from '../config/businessPrefill';
import { businessDetailsValid, checkPanelVisible } from '../config/businessDetailsValidity';
import { detailsRequirementsForCheck, isManualEntry, registerRecordNoteShown } from '../config/businessRegisterGap';
import { BusinessSearchInsteadLink } from './BusinessNotListed';
import { regionAnswered } from '../config/businessRegion';

// Business (KYB) registry details, two screens: 'pick' names WHICH company,
// 'details' confirms what the register said. Continue runs the paid check and
// moves between them. Mirrors the web SDK's BusinessDetailsStep (lockstep).

export function BusinessDetailsStep(): React.ReactElement {
  const config = useVerificationConfig();
  const t = useText();
  const { code: language } = useFlowLanguage();
  const store = useVerificationStore();
  const business = useFlowState((s) => s.business);
  const check = useFlowState((s) => s.businessCheck);
  // No search by name (switched off, or refused for this attempt) asks for the
  // registration number on the first screen instead; Continue still checks the
  // register and fills the second. Never "no matches" ("not registered").
  const [searchRefused, setSearchRefused] = useState<string | null>(null);
  // "Not in the registry?": the full form at once, typed in, and Continue
  // goes on without asking the register (config/businessRegisterGap.ts).
  const manual = isManualEntry(check.status);
  const searchOn = nameSearchOffered(config.business) && searchRefused === null;
  const [stepPhase, setPhase] = useState<'pick' | 'details'>('pick');
  // Typed in by choice is always the full form, coming back to the step too.
  const phase = manual ? 'details' : stepPhase;
  // Read on every render (a config changing while mounted lands right).
  const picked = business.registrationNumber.trim() !== '';
  const view = businessPickView({
    searchOffered: nameSearchOffered(config.business),
    refused: searchRefused !== null,
    picked,
  });
  // Production never shows the test-result toggle, and never honours a pin.
  const isSandbox = useFlowState((s) => s.serverConfig.environment) !== 'PRODUCTION';
  // "Not in the registry?" and back (the pin and what is cleared: store/businessCheck.ts).
  const chooseManualEntry = (on: boolean) => {
    store.getState().setBusinessManualEntry(on);
    setPhase('pick');
  };
  const geoCountry = useFlowState((s) => s.serverConfig.geoCountry);

  const workflowBusiness = config.business;
  const countries = useMemo(() => businessCountriesFor(workflowBusiness), [workflowBusiness]);
  // The visitor's pick, then the workflow's PRIMARY country, then the head.
  const country = business.country ?? workflowBusiness?.country ?? countries[0] ?? '';
  const products = useMemo(
    () => businessProductsForCountry(workflowBusiness, country),
    [workflowBusiness, country],
  );
  const product = products.includes(business.product ?? '') ? business.product! : products[0]!;
  const productDef = getBusinessProductDef(product);

  // The search carries the region picker; without it number entry (or the
  // typed-in form) has to.
  const regions = useBusinessRegions(view.numberEntry || manual ? country : '');
  // The workflow's requirements, and on the details screen, once a register
  // could not find the company, every field the server asked for as well.
  const workflowRequirements = {
    modes: companyInfoFieldModes(workflowBusiness),
    nameRequired: workflowBusiness?.requireRegistrationName === true,
  };
  const { modes, nameRequired } =
    phase === 'details' ? detailsRequirementsForCheck(workflowRequirements, check) : workflowRequirements;
  const showCompanyInfo = Object.values(modes).some((m) => m !== 'off');
  const showContactEmail = keyPeopleNeedsContactEmail(workflowBusiness);

  const set = <K extends keyof typeof business>(key: K, value: (typeof business)[K]): void =>
    store.getState().setBusinessField(key, value);

  const regHint = registrationNumberHint(country, productDef, t, language);
  const regNumber = business.registrationNumber;
  const formatOk =
    !regHint.isValidFormat || regNumber.trim() === '' || regHint.isValidFormat(regNumber);
  const numberValid = regNumber.trim().length >= 2 && formatOk;

  const isFormValid = businessDetailsValid({
    phase,
    business,
    modes,
    product,
    numberValid,
    nameRequired,
    showContactEmail,
    regionMissing: !regionAnswered(regions, business),
  });

  const checking = check.status === 'checking';
  // What both the number box and the details screen are drawn from.
  const fieldProps = {
    business, productDef, regHint, numberValid, formatOk, requireName: nameRequired, regions, onChange: set,
  };

  const handleContinue = async (): Promise<void> => {
    if (!isFormValid || checking) return;
    // Persist the resolved country/product, only when different: these are
    // identity keys, and an unchanged write would reset the check just run.
    if (business.country !== country) set('country', country);
    if (business.product !== product) set('product', product);

    // The paid registry check (none for a company typed in by choice). Only a
    // definitive "not on the register" stops the flow; a short balance or an
    // outage continues to submission.
    const { canContinue, company } = await store.getState().checkBusiness();
    if (!canContinue) return;

    // First Continue ends at the details screen, to confirm what it said.
    if (phase === 'pick') {
      const { patch, prefilled } = registerPrefillPatch(company, store.getState().business);
      if (prefilled.length > 0) store.getState().applyBusinessPrefill(patch, prefilled);
      setPhase('details');
      return;
    }
    store.getState().nextStep();
  };

  return (
    <View>
      <BusinessRegistryPickers
        country={country}
        countries={countries}
        product={product}
        products={products}
        geoCountry={geoCountry}
        onCountry={(code) => {
          set('country', code);
          set('product', null); // products narrow per country: clear a stale pick
          store.getState().setBusinessRegion(''); // and so do regions
        }}
        onProduct={(key) => set('product', key)}
      />

      {/* Hidden, not unmounted, so Change keeps the query and results. */}
      {searchOn ? (
        <View style={{ display: phase === 'pick' && country && view.search ? 'flex' : 'none' }}>
        <BusinessSearch
          country={country}
          onRefused={(message) => setSearchRefused(message ?? t('business.search.refused'))}
          onPicked={(hit) => {
            // Names the company only: the register is asked on Continue.
            set('registrationNumber', hit.registrationNumber);
            set('registrationName', pickedBusinessName(hit.name));
          }}
          onManualEntry={() => chooseManualEntry(true)}
        />
        </View>
      ) : null}

      {phase === 'pick' && view.numberEntry ? (
        <BusinessNumberEntry
          {...fieldProps}
          notice={searchRefused}
          country={country}
          isSandbox={isSandbox}
        />
      ) : null}

      {phase === 'pick' && view.card ? (
        <BusinessPickedSection
          country={country}
          name={business.registrationName}
          registrationNumber={regNumber}
          isSandbox={isSandbox}
          onChange={() => {
            // Back to the search rather than an undo: they are changing WHICH
            // company this is about, and the fields belong to the old one.
            set('registrationNumber', '');
            set('registrationName', '');
          }}
        />
      ) : null}

      {phase === 'details' && manual ? <BusinessSearchInsteadLink onPress={() => chooseManualEntry(false)} /> : null}
      {phase === 'details' ? (
        <BusinessDetailsFields
          {...fieldProps}
          country={country}
          geoCountry={geoCountry}
          modes={modes}
          showCompanyInfo={showCompanyInfo}
          showContactEmail={showContactEmail}
          showRegisterNote={registerRecordNoteShown(check.status)}
        />
      ) : null}

      {checkPanelVisible(check.status) ? (
        <>
          <View style={{ height: spacing.lg }} />
          <BusinessCheckPanel check={check} />
        </>
      ) : null}

      <View style={{ height: spacing.lg }} />
      <UiButton
        label={
          checking ? t('business.details.checking') : phase === 'details' ? t('business.details.confirm') : t('common.continue')
        }
        onPress={() => void handleContinue()}
        loading={checking}
        disabled={!isFormValid || checking}
      />
    </View>
  );
}

