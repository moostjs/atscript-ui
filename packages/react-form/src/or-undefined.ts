/**
 * `T` for an app that compiles with `exactOptionalPropertyTypes`: `undefined` is the same as left out.
 *
 * @internal
 */
export type OrUndefined<T> = {
  [K in keyof T]: object extends Pick<T, K> ? T[K] | undefined : T[K];
};
