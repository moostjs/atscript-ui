import {
  computed,
  shallowRef,
  type ComputedRef,
  type ShallowRef,
  type Unit,
} from "../../reactivity";
import type { ReactiveTableState } from "../types";

/**
 * What a part with totals shows while the rows are searched and the server has no totals for that:
 * `"says"`: the sentence, and a button that takes the search away; `"quiet"`: a dash, as another part
 * of the page says it.
 */
export type SearchNote = "says" | "quiet";

export interface SearchNotePart {
  /** `undefined`: there are totals. */
  searchNote: ComputedRef<SearchNote | undefined>;
  /** Takes the search text away, and leaves the filters. */
  clearSearch: () => void;
}

/**
 * Who says it, whatever starts first: key figures stand above the charts and the table, also when they
 * come later; own markup for totals may not know the note, so it is asked last.
 */
export type SearchNotePlace = "head" | "body" | "own";
const PLACES: readonly SearchNotePlace[] = ["head", "body", "own"];

interface Part {
  place: SearchNotePlace;
  /** It has something on the page. */
  isShown: () => boolean;
}

const parts = new WeakMap<ReactiveTableState, ShallowRef<readonly Part[]>>();

function partsOf(state: ReactiveTableState): ShallowRef<readonly Part[]> {
  let own = parts.get(state);
  if (!own) parts.set(state, (own = shallowRef([])));
  return own;
}

/** Of all parts of a table that are started one says it: by their place, then in their order. */
export function createSearchNote(
  state: ReactiveTableState,
  isShown: () => boolean,
  place: SearchNotePlace = "body",
): SearchNotePart & Unit {
  const all = partsOf(state);
  const mine: Part = { place, isShown };
  return {
    searchNote: computed(() => {
      if (!state.grouped.hasNoTotals.value) return undefined;
      const shown = all.value.filter((part) => part.isShown());
      const place = PLACES.find((one) => shown.some((part) => part.place === one));
      return shown.find((part) => part.place === place) === mine ? "says" : "quiet";
    }),
    clearSearch() {
      state.searchTerm.value = "";
      state.grouped.settle();
    },
    start() {
      all.value = [...all.value, mine];
      return () => {
        all.value = all.value.filter((part) => part !== mine);
      };
    },
  };
}
