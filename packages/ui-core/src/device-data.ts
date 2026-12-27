/**
 * When the server gave this answer, if it now comes from the device and not from the server, in
 * milliseconds; `undefined` for an answer of the server.
 *
 * The one place where a store on the device tells it. There is none yet, so nothing does.
 */
export function deviceTimeOf(_answer: unknown): number | undefined {
  return undefined;
}
