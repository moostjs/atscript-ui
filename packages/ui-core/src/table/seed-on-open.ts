import { watch, type Unit } from "../reactivity";

/**
 * Runs `seed` each time a dialog opens while started, and at the start when it is open already.
 * `source` is truthy while it is open; another truthy value (the next column of a filter dialog)
 * counts as opening again. A stop and start keeps the draft of a dialog that stayed open.
 */
export function createSeedOnOpen(source: () => unknown, seed: () => void): Unit {
  let seen: unknown;
  return {
    start: () =>
      watch(
        source,
        (now) => {
          if (now && now !== seen) seed();
          seen = now;
        },
        { immediate: true },
      ),
  };
}
