// The tester's "Test data" picker beside the ID number field (2026-12-12):
// for an ID typed as a number only (no document capture), a small control at
// the end of the field's label row opens a sheet of the ID type's test IDs,
// one per outcome, and picking one fills the field. The list is the server's
// (`GET /sandbox/test-ids`), answered in Sandbox and Development only, so the
// control is never drawn in Production. The environment is the server's
// (`serverConfig.environment`), never the key prefix. The same rules as the
// web and Flutter SDKs (lib/test-ids.ts, config/test_ids.dart).

/** How an outcome reads at a glance: verified, undecided (not found, an error), failed. */
export type TestIdTone = 'success' | 'warning' | 'danger';

/** One published test ID, as the server lists it. */
export interface SandboxTestId {
  /** The number, exactly as it goes into the field. */
  number: string;
  /** The outcome it gives (a scenario key), translated through `testIds.outcome.<outcome>`. */
  outcome: string;
  /** The server's English label, for an outcome this SDK has no text for. */
  label: string;
  tone: TestIdTone;
}

/**
 * The outcomes this SDK has its own words for (those a number-only ID is
 * published with), each to its text key. Any other outcome shows the server's label.
 */
export const TEST_ID_OUTCOME_KEYS: Readonly<Record<string, string>> = {
  verified: 'testIds.outcome.verified',
  not_found: 'testIds.outcome.notFound',
  gov_validation_failed: 'testIds.outcome.govValidationFailed',
  selfie_mismatch: 'testIds.outcome.selfieMismatch',
  gov_data_mismatch: 'testIds.outcome.govDataMismatch',
  provider_error: 'testIds.outcome.providerError',
  unsupported_id_type: 'testIds.outcome.unsupportedIdType',
  media_not_found: 'testIds.outcome.mediaNotFound',
  insufficient_credits: 'testIds.outcome.insufficientCredits',
  system_error: 'testIds.outcome.systemError',
  id_type_not_enabled: 'testIds.outcome.idTypeNotEnabled',
  gov_db_check_disabled: 'testIds.outcome.govDbCheckDisabled',
  sandbox_not_found: 'testIds.outcome.sandboxNotFound',
  sandbox_failed: 'testIds.outcome.sandboxFailed',
  age_restricted: 'testIds.outcome.ageRestricted',
  age_unverified: 'testIds.outcome.ageUnverified',
  identity_suspended: 'testIds.outcome.identitySuspended',
};

/** The outcomes with a text of their own. */
export const TEST_ID_OUTCOMES = Object.keys(TEST_ID_OUTCOME_KEYS);

/** PURE. Whether the server environment simulates test IDs: Sandbox and Development, never Production. */
export function testIdsOffered(environment: string | null | undefined): boolean {
  return environment === 'SANDBOX' || environment === 'DEVELOPMENT';
}

/**
 * PURE. Whether the "Test data" control is drawn: test IDs are simulated here,
 * this is not the builder's preview, the ID is typed as a number only, and the
 * server listed at least one test ID for it.
 */
export function testIdsControlShown(input: {
  environment: string | null | undefined;
  previewMode?: boolean;
  numberOnly: boolean;
  testIds: readonly SandboxTestId[];
}): boolean {
  if (input.previewMode || !input.numberOnly) return false;
  return testIdsOffered(input.environment) && input.testIds.length > 0;
}

/** PURE. A row's label: this SDK's text for the outcome, else the server's own. */
export function testIdLabel(row: SandboxTestId, t: (key: string) => string): string {
  const key = Object.prototype.hasOwnProperty.call(TEST_ID_OUTCOME_KEYS, row.outcome) ? TEST_ID_OUTCOME_KEYS[row.outcome] : undefined;
  return key ? t(key) : row.label;
}

/** PURE. Only well-formed rows from the server, so a bad row never breaks the sheet. */
export function sandboxTestIdsFrom(body: unknown): SandboxTestId[] {
  const list = (body as { testIds?: unknown } | null)?.testIds;
  if (!Array.isArray(list)) return [];
  return list.filter(
    (row): row is SandboxTestId =>
      typeof row?.number === 'string' &&
      row.number !== '' &&
      typeof row.outcome === 'string' &&
      typeof row.label === 'string' &&
      (row.tone === 'success' || row.tone === 'warning' || row.tone === 'danger'),
  );
}

/**
 * Picking a row: the field takes the number (formatted as the field formats
 * what is typed), the sheet closes, and focus goes back to the field. Nothing
 * is submitted.
 */
export function pickTestId(
  row: SandboxTestId,
  actions: { fill: (value: string) => void; close: () => void; refocus: () => void },
): void {
  actions.fill(row.number);
  actions.close();
  actions.refocus();
}

/** Letters and digits only, upper case: how a field's value and a test ID are compared. */
const bare = (value: string) => value.replace(/[^0-9a-z]/gi, '').toUpperCase();

/** PURE. Whether `row` is the ID already in the field (its row shows selected). */
export function testIdSelected(row: SandboxTestId, value: string | null | undefined): boolean {
  return !!value && bare(row.number) !== '' && bare(row.number) === bare(value);
}

/** PURE. The test ID already in the field, if any: the control then shows its outcome. */
export function selectedTestId(testIds: readonly SandboxTestId[], value: string | null | undefined): SandboxTestId | null {
  return testIds.find((row) => testIdSelected(row, value)) ?? null;
}
