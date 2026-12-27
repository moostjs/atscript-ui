import { computed, type ComputedRef, type Unit } from "../../reactivity";
import {
  createPagePart,
  partsOf,
  speakerOf,
  type OfflineNotePart,
  type PagePart,
} from "../page-parts";
import type { ReactiveTableState } from "../types";

/**
 * What a part with totals shows while the rows are searched and the server has no totals for that:
 * `"says"`: the sentence, and a button that takes the search away; `"quiet"`: a dash, as another part
 * of the page says it.
 */
export type SearchNote = "says" | "quiet";

export interface SearchNotePart extends OfflineNotePart {
  /** `undefined`: there are totals. */
  searchNote: ComputedRef<SearchNote | undefined>;
  /** Takes the search text away, and leaves the filters. */
  clearSearch: () => void;
}

/** Of all parts of a table that are started one says it. */
export function createSearchNote(
  state: ReactiveTableState,
  part: Omit<PagePart, "hasTotals">,
): SearchNotePart & Unit {
  const mine: PagePart = { ...part, hasTotals: true };
  const page = createPagePart(state, mine);
  const all = partsOf(state);
  return {
    ...page,
    searchNote: computed(() => {
      if (!state.grouped.hasNoTotals.value) return undefined;
      return speakerOf(all.value.filter(({ hasTotals }) => hasTotals)) === mine ? "says" : "quiet";
    }),
    clearSearch() {
      state.searchTerm.value = "";
      state.grouped.settle();
    },
  };
}
