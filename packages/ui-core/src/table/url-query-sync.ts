import { watch, type Ref, type Unit } from "../reactivity";
import type { ReactiveTableState } from "./types";

/**
 * Reads the URL's query string (`urlQuery`) into the table: at the start, then on navigation and
 * Back / Forward. The table writes its own changes through `onUrlQueryChange`.
 *
 * `applyUrlQuery` decides by the URL itself: a `$snapshot` URL (every URL the table writes)
 * replaces the filters and sorters, a marker-less deep link overlays the ones the table booted
 * with. So the first read waits for the table definition (the parsing follows the schema) and
 * the preset bootstrap; it then sets `ready`, which gates the first fetch (`urlQueryReady`).
 * `preset.ready` is `true` for a table without presets.
 *
 * `isLate` tells an older URL of the table that an app hands back while a newer one is on its way
 * (see `createEchoes`): it is not read.
 */
export function createUrlQuerySync(
  state: ReactiveTableState,
  urlQuery: Ref<string | undefined>,
  ready: Ref<boolean>,
  isLate?: (query: string) => boolean,
): Unit {
  // The definition and the presets fire the watcher too. The echo guard of `applyUrlQuery` does
  // not cover that: after an overlay the table's URL also carries the baseline's fields and no
  // longer equals the deep link.
  let lastSeen: string | undefined;
  return {
    start: () =>
      watch(
        [state.tableDef, urlQuery, state.preset.ready],
        ([def, value, presetReady]) => {
          if (def === null || !presetReady) return;
          const query = typeof value === "string" ? value : "";
          if (query !== lastSeen && !isLate?.(query)) state.applyUrlQuery(query);
          lastSeen = query;
          ready.value = true;
        },
        { immediate: true },
      ),
  };
}
