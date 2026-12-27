/**
 * When the server gave this answer, if it now comes from the device and not from the server, in
 * milliseconds; `undefined` for an answer of the server.
 *
 * The one place that knows a store on the device. The client of `@atscript/db-client` has none, so
 * nothing is from there; with one it is `offlineInfo(answer)?.fetchedAt`.
 */
export function deviceTimeOf(_answer: unknown): number | undefined {
  return undefined;
}
