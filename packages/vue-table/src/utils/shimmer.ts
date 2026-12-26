const SHIMMER_DURATION_MS = 4200;

/**
 * The `animation-delay` of a skeleton row: with the time since the last shared start of the
 * animation, all rows move together, whenever each was mounted.
 */
export const shimmerDelay = (): string => `-${performance.now() % SHIMMER_DURATION_MS}ms`;
