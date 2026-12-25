import { useInsertionEffect, useState } from "react";

/**
 * What the last render had, for functions called later: by an event, an effect, the core. It is
 * there before any layout effect of that render, also one of a child. Never read it while
 * rendering.
 *
 * @internal
 */
export function useLatest<T>(value: T): { readonly current: T } {
  const [latest] = useState(() => ({ current: value }));
  useInsertionEffect(() => setLatest(latest, value));
  return latest;
}

function setLatest<T>(latest: { current: T }, value: T): void {
  latest.current = value;
}
