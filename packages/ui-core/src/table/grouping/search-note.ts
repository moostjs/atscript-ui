import { computed, type ComputedRef, type Unit } from "../../reactivity";
import {
  createPagePart,
  partsOf,
  speakerOf,
  type OfflineNotePart,
  type PagePart,
} from "../page-parts";
import { serverWaitOf } from "../server-wait";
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

export interface BusyNotePart {
  /**
   * "The server is busy, waiting…": once the numbers of this part have waited two seconds because
   * the server is asked too often. Of the parts that wait only one has it, the others have an empty
   * text; groups go first, with it in their `note`.
   */
  busyNote: ComputedRef<string>;
}

/** Of all parts of a table that are started one says it. */
export function createSearchNote(
  state: ReactiveTableState,
  part: Omit<PagePart, "hasTotals">,
): SearchNotePart & BusyNotePart & Unit {
  const mine: PagePart = { ...part, hasTotals: true };
  const page = createPagePart(state, mine);
  const all = partsOf(state);
  const { isBusy } = serverWaitOf(state);
  return {
    ...page,
    searchNote: computed(() => {
      if (!state.grouped.hasNoTotals.value) return undefined;
      return speakerOf(all.value.filter(({ hasTotals }) => hasTotals)) === mine ? "says" : "quiet";
    }),
    busyNote: computed(() => {
      if (!isBusy.value) return "";
      // An export waits as well, but says so itself. The first answer ends it for all, so the words
      // do not move from one part to the next.
      const waiting = all.value.filter((one) => one.isShown() && one.isAwaited?.());
      const speaker = waiting.find((one) => one.hasPlace) ?? speakerOf(waiting);
      return speaker === mine ? state.textOptions.value.t!("UI_SERVER_BUSY") : "";
    }),
    clearSearch() {
      state.searchTerm.value = "";
      state.grouped.settle();
    },
  };
}
