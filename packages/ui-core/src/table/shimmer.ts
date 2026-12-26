/** The duration of the animation `as-window-skeleton-row`. */
const SHIMMER_MS = 4200;

/** The `animation-delay` of a row that is loading: the stripes of all move together, whenever each came. */
export const shimmerDelay = (): string => `-${performance.now() % SHIMMER_MS}ms`;
