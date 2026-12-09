import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';

import { useOptionalVerificationConfig } from '../components/runtime';
import { deviceLanguageTags, isRightToLeft, resolveLanguage } from './language';
import { heldPack, languagePack, preloadFlowLanguage, subscribePacks, type LanguagePack } from './language-pack';

export interface FlowLanguage {
  /** The supported language the flow is shown in, e.g. `fr` or `pt-BR`. */
  code: string;
  /** Written right to left (Arabic, Hebrew, Persian). */
  rtl: boolean;
  /** The language's translations, or null for English or until downloaded. */
  pack: LanguagePack | null;
}

/**
 * The `language` asked for by the props, for what renders before the flow's
 * runtime exists: the trigger button and the workflow gate's loading and
 * error screens (i18n/FlowLanguageRoot.tsx provides it).
 */
export const RequestedLanguageContext = createContext<string | null | undefined>(undefined);

/**
 * The language the flow is shown in: the configured `language` (`auto` reads
 * the device's), matched to a supported one, with its translations. Inside the
 * flow the resolved config's `language` counts; before it, the props'.
 */
export function useFlowLanguage(): FlowLanguage {
  const fromProps = useContext(RequestedLanguageContext);
  const config = useOptionalVerificationConfig();
  const requested = config?.language ?? fromProps;
  const code = useMemo(() => resolveLanguage(requested, deviceLanguageTags()), [requested]);
  // The pack is downloaded (i18n/language-pack.ts): re-render when it arrives.
  const version = useSyncExternalStore(subscribePacks, () => heldPack(code)?.version ?? null);
  // Usually already fetched when the flow mounted; this covers a language that
  // changed since, and a flow opened with no network then.
  const apiKey = config?.apiKey;
  const devUrl = config?.devUrl;
  useEffect(() => {
    if (apiKey) void preloadFlowLanguage({ apiKey, devUrl, language: code });
  }, [apiKey, devUrl, code]);
  return useMemo(() => ({ code, rtl: isRightToLeft(code), pack: languagePack(code) }), [code, version]);
}
