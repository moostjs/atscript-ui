import {
  groupKey,
  loadTotals,
  measureRefs,
  totalKey,
  type GroupingField,
  type GroupingSort,
  type GroupingTotal,
  type GroupStep,
  type TableGroupingInput,
  type TotalsPage,
} from "@atscript/ui-table";
import { computed, shallowRef, type ComputedRef, type Ref, type Unit } from "../../reactivity";
import { startUnits } from "../../units";
import type { ReactiveTableState } from "../types";
import { filterOn } from "./choices";
import { createLoader, createLoads, orUnknown, type Asked, type Loader } from "./loader";
import { requestShareOf, type RequestShare } from "./request-share";
import { pageSizeOf, type Round } from "./rounds";
import { createSearchNote, type BusyNotePart, type SearchNotePart } from "./search-note";
import { createGroupingTexts, type TotalCell, type TotalInfo, type TotalLine } from "./texts";

/** What a place on the page shows of a table with totals: without `by` the totals of all its rows. */
export interface TableTotalsOptions {
  /** One result per value of this field; a timestamp alone takes the period of its column. */
  by?: string | GroupingField;
  /** Default: the totals of the table's grouping. */
  totals?: readonly GroupingTotal[];
  /** With `by`: how many groups, 50 by default and 100 at most. */
  limit?: number;
  /** With `by`: default by the group itself. */
  sort?: GroupingSort;
  /**
   * `false`: the user's filter on the field `by` does not count here, so that a chart keeps its other
   * bars when one is chosen. Filters of the app always count.
   */
  ownFilter?: boolean;
}

/** One group, or all rows. */
export interface TotalsRow {
  key: string;
  /** Empty for all rows. */
  path: readonly GroupStep[];
  /** The value of the group; `null` for the rows without one. */
  value: unknown;
  text: string;
  /** In the order of `totals`. */
  cells: TotalCell[];
}

/** A total over all rows, for a page that shows it large. */
export interface TotalNumber extends TotalInfo {
  /** One per currency or unit, "–" for no value at all. Empty before the first numbers. */
  lines: TotalLine[];
  /**
   * The lines to keep room for, so that what stands below does not move when a filter leaves fewer
   * currencies: the most there were since these totals are shown and the user filters by another
   * currency. A click in a chart by the currency is none.
   */
  lineCount: number;
  /**
   * The texts to keep the width of, in the same time: the longest one of each currency or unit.
   * Numbers that wrap then stay in the row they are in.
   */
  roomLines: string[];
  /** Its first number is on its way. */
  loading: boolean;
}

/** The totals of one place: one query, sent while started. */
export interface TableTotals extends Unit, SearchNotePart, BusyNotePart {
  /** Without `by`: the totals with their numbers, for `AsNumbers`. */
  numbers: ComputedRef<TotalNumber[]>;
  totals: ComputedRef<TotalInfo[]>;
  /** Without `by` one row, as soon as it is loaded. While newer numbers load, those of before. */
  rows: ComputedRef<TotalsRow[]>;
  /** Also before the first numbers. Not during a silent refresh. */
  loading: ComputedRef<boolean>;
  /** The numbers there are will be replaced: newer ones are on their way. */
  outdated: ComputedRef<boolean>;
  /** Why there are no numbers; `refresh` asks again. */
  error: Readonly<Ref<Error | null>>;
  /** There are groups behind the last one. */
  more: ComputedRef<boolean>;
  refresh: () => void;
}

/** {@link TableTotals} without the rounds that tell it when to load. */
export interface TotalsPart extends Pick<Loader<TotalsPage>, "run" | "drop" | "isComing" | "age"> {
  view: Omit<TableTotals, "refresh" | "start" | keyof (SearchNotePart & BusyNotePart)>;
  /** Names what is asked; empty: nothing. */
  key: () => string;
  /**
   * `TotalsPage.settled` of the numbers there are, or with a round only if they were loaded for it:
   * another filter may let in more currencies.
   */
  settled: (round?: Round) => readonly string[] | undefined;
}

const NO_VALUE: TotalLine = { key: "0", text: "–", entry: undefined };

interface AskedTotals extends Asked {
  totals: readonly GroupingTotal[];
  by?: GroupingField;
  sort?: GroupingSort;
  limit?: number;
}

export function createTableTotals(
  state: ReactiveTableState,
  options: () => TableTotalsOptions = () => ({}),
): TableTotals {
  const { view, key, run, drop, age } = createTotalsPart(state, options);
  const loads = createLoads(
    state,
    { run, drop, loading: view.loading },
    {
      scope() {
        const { by, ownFilter } = options();
        const isWithout = ownFilter === false && by;
        return state.grouped.scope(
          isWithout ? (typeof by === "string" ? by : by.field) : undefined,
        );
      },
      also: key,
    },
  );
  // Nothing to total for this user: nothing on the page.
  const note = createSearchNote(state, {
    place: "own",
    isShown: () => key() !== "",
    age: () => age.value,
    isAwaited: () => view.loading.value,
  });
  const { searchNote, clearSearch, offlineNote, busyNote, ...search } = note;
  return {
    ...view,
    error: orUnknown(state, () => view.error.value),
    searchNote,
    clearSearch,
    offlineNote,
    busyNote,
    refresh: loads.refresh,
    start: () => startUnits([search, loads]),
  };
}

/** `onLanded`: a request has ended, with numbers or without. */
export function createTotalsPart(
  state: ReactiveTableState,
  options: () => TableTotalsOptions,
  onLanded?: () => void,
): TotalsPart {
  const { grouped } = state;
  const share = requestShareOf(state);
  const texts = createGroupingTexts(state);

  /** What the options say, where they say more than the grouping of the table. */
  const input = computed<TableGroupingInput | undefined>(() => {
    const { by, totals, sort } = options();
    if (!by && !totals) return undefined;
    return {
      by: by ? [by] : [],
      totals: totals ?? state.grouping.value?.totals,
      ...(by && sort && { sort }),
    };
  });

  const asked = computed<AskedTotals | null>(() => {
    const grouping = state.grouping.value;
    if (!grouping) return null;
    const isByField = !!input.value?.by?.length;
    const own = input.value ? grouped.resolve(input.value) : { by: [], totals: grouping.totals };
    const by = own.by[0];
    if (isByField ? !by : own.totals.length === 0) return null;
    const out = {
      totals: own.totals,
      by,
      sort: own.sort,
      limit: by && pageSizeOf(options().limit),
    };
    const names = own.totals.map(totalKey).toSorted();
    return {
      ...out,
      hasPeriods: by?.period !== undefined,
      key: JSON.stringify({ ...out, totals: names }),
    };
  });

  /** The totals of the numbers there are. */
  const loaded = shallowRef<ReadonlySet<string>>(new Set());
  const loader = createLoader<AskedTotals, TotalsPage>(state, {
    asked: () => asked.value,
    load: ({ totals, by, sort, limit }, { scope, clock }, ask) =>
      loadTotals(state.tableDef.value!, { scope, totals, by, sort, limit, clock }, ask),
    onLoaded(next, { by, totals }, round) {
      loaded.value = new Set(totals.map(totalKey));
      if (by) return texts.load(by, next.groups);
      rememberRefs(share.refs, round, next);
      keepRoom();
    },
    onLanded,
  });
  const { page, loading, outdated, error } = loader;

  const totals = computed(() => (asked.value ? texts.totals(asked.value.totals) : []));
  const rows = computed<TotalsRow[]>(() => {
    const what = asked.value;
    if (!page.value || !what) return [];
    return page.value.groups.map((group) => {
      const step = group.path.at(-1);
      return {
        key: groupKey(group.path),
        path: group.path,
        value: step ? step.value : null,
        text: step ? texts.group(step) : "",
        cells: texts.cells(group, what.totals),
      };
    });
  });

  /** The most lines of each total and their longest texts, by its key, and what that is for. */
  const room = shallowRef<{ key: string; totals: ReadonlyMap<string, Room> }>();

  const numbers = computed<TotalNumber[]>(() => {
    const [all] = rows.value;
    return totals.value.map((info, i) => {
      const isThere = all !== undefined && (loaded.value.has(info.key) || !loading.value);
      const filled = all?.cells[i]!.lines.filter((line) => line.text) ?? [];
      const isNone = isThere || grouped.hasNoTotals.value;
      const lines = isNone && filled.length === 0 ? [NO_VALUE] : filled;
      const { lineCount, texts } = roomOf(lines, room.value?.totals.get(info.key));
      return {
        ...info,
        lines,
        lineCount,
        roomLines: [...texts.values()],
        loading: !isThere && loading.value,
      };
    });
  });

  /** With the numbers, not with the filter: until they come, the old ones need their room. */
  function keepRoom(): void {
    const fields = totals.value.flatMap(({ column }) => (column ? measureRefs(column) : []));
    const filters = [...new Set(fields)].map((field) => {
      const { conditions, click } = filterOn(state, field);
      return [field, click?.before ?? conditions];
    });
    const key = JSON.stringify([asked.value?.key, filters]);
    const before = room.value?.key === key ? room.value.totals : undefined;
    const kept = numbers.value.map(({ key, lines }): [string, Room] => [
      key,
      roomOf(lines, before?.get(key)),
    ]);
    room.value = { key, totals: new Map(kept) };
  }

  const view: TotalsPart["view"] = {
    numbers,
    totals,
    rows,
    loading,
    outdated,
    error,
    more: computed(() => page.value?.more ?? false),
  };
  return {
    view,
    key: () => asked.value?.key ?? "",
    run(round) {
      if (round && input.value) grouped.report(input.value);
      loader.run(round);
    },
    drop: loader.drop,
    age: loader.age,
    isComing: loader.isComing,
    settled: (round) => (round && !loader.isOf(round) ? undefined : page.value?.settled),
  };
}

interface Room {
  lineCount: number;
  /** By currency and unit: the key of a line is only its place. */
  texts: ReadonlyMap<string, string>;
}

/** The room these lines need, or `before` where that is more. Digits are equally wide. */
function roomOf(lines: readonly TotalLine[], before?: Room): Room {
  const texts = new Map(before?.texts);
  for (const { entry, text } of lines) {
    const key = JSON.stringify(entry?.refs ?? {});
    if (text.length > (texts.get(key)?.length ?? 0)) texts.set(key, text);
  }
  return { lineCount: Math.max(1, lines.length, before?.lineCount ?? 0), texts };
}

/** Tells the charts of the same rows the currency and the unit of all of them. */
function rememberRefs(known: RequestShare["refs"], round: Round, page: TotalsPage): void {
  for (const entries of Object.values(page.groups[0]!.totals)) {
    const refs = entries.length === 1 ? entries[0]!.refs : undefined;
    const fields = Object.keys(refs ?? {});
    if (fields.length > 0 && fields.every((field) => page.settled?.includes(field))) {
      known.set(round, fields, [refs!]);
    }
  }
}
