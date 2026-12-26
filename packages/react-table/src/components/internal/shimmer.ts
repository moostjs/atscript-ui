import { useState } from "react";

const SHIMMER_MS = 4200;

/** The `animationDelay` of a row that is loading: the stripes of all move together, whenever each came. */
export function useShimmerDelay(): string {
  const [delay] = useState(() => `-${performance.now() % SHIMMER_MS}ms`);
  return delay;
}
