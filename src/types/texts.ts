import type { WorkflowTexts } from '../i18n/types';

/**
 * The custom-texts options, split from config.ts (200-line rule). Mirrors the
 * web SDK's `texts` and `language` props.
 */
export interface VerificationTextsConfig {
  /**
   * Custom copy by language then key, e.g. `{ en: { 'common.continue': 'Next' } }`.
   * Usually set by a workflow (it rides `workflowId`). Only the customisable
   * keys are read; unset or blank texts keep the SDK default.
   */
  texts?: WorkflowTexts;

  /**
   * The language the flow is shown in: a supported code (`fr`, `pt-BR`), or
   * `auto` for the device's own. Unset keeps English. A workflow may set it;
   * this prop wins over the workflow's.
   */
  language?: string;

  /**
   * Lets the person change the language on the first screen. A workflow may
   * set it; this prop wins over the workflow's. Default off.
   */
  languageSelector?: boolean;
}
