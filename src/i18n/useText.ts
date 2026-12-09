import { useMemo } from 'react';

import { useOptionalVerificationConfig } from '../components/runtime';
import { createTextFn } from './translate';
import { useFlowLanguage } from './useFlowLanguage';
import type { TextFn } from './types';

/**
 * `t(key, vars?, legacy?)` for the current workflow, in the flow's language:
 * its custom copy in that language, else the SDK's translation, else the
 * English chain (see resolveText). `{firstName}`, `{lastName}` and
 * `{businessName}` are filled from `userData` everywhere, so any text may use
 * them. Outside the runtime provider it returns the defaults.
 */
export function useText(): TextFn {
  const config = useOptionalVerificationConfig();
  const { code, pack } = useFlowLanguage();
  const texts = config?.texts;
  const firstName = config?.userData?.firstName;
  const lastName = config?.userData?.lastName;
  const businessName = config?.userData?.businessName;
  return useMemo(
    () => createTextFn(texts, code, { firstName, lastName, businessName }, pack),
    [texts, code, pack, firstName, lastName, businessName],
  );
}

/**
 * The SDK's own words in the flow's language, without the workflow's copy:
 * for a screen that must tell whether a text is the org's own or the stock
 * one, which a comparison with the English would get wrong in any other
 * language.
 */
export function useStockText(): TextFn {
  const config = useOptionalVerificationConfig();
  const { code, pack } = useFlowLanguage();
  const firstName = config?.userData?.firstName;
  const lastName = config?.userData?.lastName;
  const businessName = config?.userData?.businessName;
  return useMemo(
    () => createTextFn(undefined, code, { firstName, lastName, businessName }, pack),
    [code, pack, firstName, lastName, businessName],
  );
}
