import type { ReactNode } from "react";

/** A component around a function of the app, so that it may use hooks. */
export function Custom<T>({ render, state }: { render: (state: T) => ReactNode; state: T }) {
  return render(state);
}
