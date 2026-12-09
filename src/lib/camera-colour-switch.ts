// ---------------------------------------------------------------------------
// The platform's off switch for the camera colour check
// (liveness/cameraColour.ts).
//
// The colour check refuses a camera feed with no colour before the liveness
// and before a document photo. A false refusal would block honest applicants,
// so Core can switch it off per organisation: it then serves
// `cameraColourCheck: false` in the workflow config (GET /workflows/:id
// `config`, /session/start `configSnapshot`) and at the top of GET /config.
// While the check is on the field is absent; `true` also reads as on.
//
// It is a platform safety switch, never an integrator option: it is not on the
// public config, a prop of that name is dropped by the workflow merge
// (config/workflowMerge.ts), and the answer is kept on the store's server
// config, which only Core's answers write. Any served source saying false
// turns the check off for the mount, and it stays off. PURE.
// ---------------------------------------------------------------------------

/** The served field's name, as Core spells it. */
export const CAMERA_COLOUR_CHECK_KEY = 'cameraColourCheck';

/** Whether one served value switches the check off: only an explicit false does. */
export function servedColourCheckOff(value: unknown): boolean {
  return value === false;
}

/**
 * The server config's value after these served values: false once any of
 * them (or the value already held) is false, else undefined (on).
 */
export function servedColourCheck(...values: unknown[]): false | undefined {
  return values.some(servedColourCheckOff) ? false : undefined;
}

/** Whether the camera colour check runs for this mount. Absent or true: it does. */
export function cameraColourCheckOn(serverConfig: { cameraColourCheck?: boolean } | null | undefined): boolean {
  return serverConfig?.cameraColourCheck !== false;
}
