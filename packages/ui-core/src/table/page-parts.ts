import { formatMoment } from "../locale/moment";
import { isCut, oldestOf, type DataAge, type OfflineRetry } from "../network";
import { computed, shallowRef, type ComputedRef, type ShallowRef, type Unit } from "../reactivity";
import type { ReactiveTableState } from "./types";

// What concerns all that a page shows of one table is said once: by one of its parts.

/**
 * Who says it, whatever starts first: key figures stand above the charts and the table, also when they
 * come later; own markup may not know the note, so it is asked last.
 */
export type PagePlace = "head" | "body" | "own";
const PLACES: readonly PagePlace[] = ["head", "body", "own"];

/** The key figures, a chart, the groups or the rows of a table. */
export interface PagePart {
  place: PagePlace;
  /** It has something on the page. */
  isShown: () => boolean;
  /** How old its rows or numbers are; `undefined`: it has none. */
  age: () => DataAge | undefined;
  /** It shows totals. */
  hasTotals?: boolean;
  /** What it shows is on its way. */
  isAwaited?: () => boolean;
  /** It has a place of its own for what is said of the page. */
  hasPlace?: boolean;
}

const parts = new WeakMap<ReactiveTableState, ShallowRef<readonly PagePart[]>>();

/** The parts that are started. */
export function partsOf(state: ReactiveTableState): ShallowRef<readonly PagePart[]> {
  let own = parts.get(state);
  if (!own) parts.set(state, (own = shallowRef([])));
  return own;
}

/** The one of `all` that says it: by their place, then in their order. */
export function speakerOf(all: readonly PagePart[]): PagePart | undefined {
  const shown = all.filter((part) => part.isShown());
  const place = PLACES.find((one) => shown.some((part) => part.place === one));
  return shown.find((part) => part.place === place);
}

export interface OfflineNotePart {
  /**
   * "Offline, data from 14:05": while the page shows rows or numbers that could not be read again
   * because there is no connection, or that come from the device; the time of the oldest ones. Only
   * one part of a page has it, the others have an empty text, as when nothing is old.
   */
  offlineNote: ComputedRef<string>;
}

/** What the button beside the note says. */
export const OFFLINE_RETRY_TEXTS: Readonly<Record<OfflineRetry, string>> = {
  ready: "UI_OFFLINE_RETRY",
  asking: "UI_OFFLINE_RETRYING",
  unanswered: "UI_OFFLINE_NO_ANSWER",
};

/** Makes `mine` a part of the page of `state` while started. */
export function createPagePart(state: ReactiveTableState, mine: PagePart): OfflineNotePart & Unit {
  const all = partsOf(state);
  return {
    offlineNote: computed(() => {
      const oldest = oldestOf(
        all.value.map(({ age }) => {
          const own = age();
          return own && (own.isOld || (!own.isOther && isCut())) ? own : undefined;
        }),
      );
      if (!oldest || speakerOf(all.value) !== mine) return "";
      const { t, locale, timeZone } = state.textOptions.value;
      return t!("UI_OFFLINE_DATA", { time: formatMoment(oldest.at, { locale, timeZone }) });
    }),
    start() {
      all.value = [...all.value, mine];
      return () => {
        all.value = all.value.filter((part) => part !== mine);
      };
    },
  };
}

/** The same for the rows of a table. */
export const createRowsPart = (state: ReactiveTableState): OfflineNotePart & Unit =>
  createPagePart(state, { place: "body", isShown: () => true, age: () => state.rowsAge.value });
