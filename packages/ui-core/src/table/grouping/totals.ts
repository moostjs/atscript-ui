import {
  groupKey,
  loadTotals,
  totalKey,
  type GroupingField,
  type GroupingSort,
  type GroupingTotal,
  type GroupStep,
  type TableGroupingInput,
  type TotalsPage,
} from "@atscript/ui-table";
import {
  computed,
  ref,
  shallowRef,
  type ComputedRef,
  type Ref,
  type ShallowRef,
  type Unit,
} from "../../reactivity";
import type { ReactiveTableState } from "../types";
import { requestShareOf, toError } from "./request-share";
import { createRounds, pageSizeOf, type Round } from "./rounds";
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
  /** Its first number is on its way. */
  loading: boolean;
}

/** The totals of one place: one query, sent while started. */
export interface TableTotals extends Unit {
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
  error: ShallowRef<Error | null>;
  /** There are groups behind the last one. */
  more: ComputedRef<boolean>;
  refresh: () => void;
}

/** {@link TableTotals} as the line over all rows of the groups, which go by what it finds. */
export interface TotalsPart extends TableTotals {
  /** `TotalsPage.settled` of the numbers there are. */
  settled: () => readonly string[] | undefined;
  isBusy: Ref<boolean>;
  /** Loads again; `share.refreshes` has been counted. */
  now: () => void;
}

const NO_VALUE: TotalLine = { key: "0", text: "–", entry: undefined };

interface Asked {
  totals: readonly GroupingTotal[];
  by?: GroupingField;
  sort?: GroupingSort;
  limit?: number;
  key: string;
}

export function createTableTotals(
  state: ReactiveTableState,
  options: () => TableTotalsOptions = () => ({}),
): TableTotals {
  const { settled: _, isBusy: __, now: ___, ...part } = createTotalsPart(state, options);
  return part;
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
  const page = shallowRef<TotalsPage | null>(null);
  const error = shallowRef<Error | null>(null);
  const isBusy = ref(false);
  let load: { signature: string; silent: boolean; abort: AbortController } | undefined;
  let loadedFor: string | undefined;
  let isRunning = false;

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

  const asked = computed<Asked | null>(() => {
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
    return { ...out, key: JSON.stringify({ ...out, totals: names }) };
  });

  function clear(): void {
    drop();
    page.value = null;
    error.value = null;
    loadedFor = undefined;
  }

  function drop(): void {
    load?.abort.abort();
    load = undefined;
    isBusy.value = false;
  }

  function run(round: Round | null): void {
    const what = asked.value;
    if (round && input.value) grouped.report(input.value);
    if (!round || !what) return clear();
    const signature = [round.signature, what.by?.period && round.clockKey, what.key].join(" ");
    if (loadedFor === signature || load?.signature === signature) return;
    void ask(what, round, signature);
  }

  async function ask(what: Asked, round: Round, signature: string): Promise<void> {
    drop();
    const silent = round.silent && page.value !== null;
    const mine = { signature, silent, abort: new AbortController() };
    load = mine;
    isBusy.value = true;
    const { totals, by, sort, limit } = what;
    const { scope, clock, epoch } = round;
    let next: TotalsPage | null = null;
    let failure: Error | null = null;
    try {
      next = await loadTotals(
        state.tableDef.value!,
        { scope, totals, by, sort, limit, clock },
        (query) => share.ask(query, { epoch, silent, signal: mine.abort.signal }),
      );
    } catch (err) {
      failure = toError(err);
    }
    if (load !== mine) return;
    load = undefined;
    loadedFor = signature;
    // After a silent refresh that failed the numbers stay.
    if (next || !silent) {
      page.value = next;
      error.value = failure;
    }
    if (next && by) texts.load(by, next.groups);
    isBusy.value = false;
    onLanded?.();
  }

  const loading = computed(() => {
    if (grouped.waiting.value) return true;
    return isBusy.value && !load?.silent;
  });

  const rounds = createRounds(state, {
    without() {
      const { by, ownFilter } = options();
      return ownFilter === false && by ? (typeof by === "string" ? by : by.field) : undefined;
    },
    also: () => asked.value?.key ?? "",
    isAwaited: () => loading.value,
    run,
  });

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

  return {
    numbers: computed(() => {
      const [all] = rows.value;
      return totals.value.map((info, i) => {
        const filled = all?.cells[i]!.lines.filter((line) => line.text) ?? [];
        const lines = all && filled.length === 0 ? [NO_VALUE] : filled;
        return { ...info, lines, loading: !all && loading.value };
      });
    }),
    totals,
    rows,
    loading,
    outdated: computed(() => loading.value && page.value !== null),
    error,
    more: computed(() => page.value?.more ?? false),
    refresh() {
      share.refreshes++;
      rounds.now();
    },
    settled: () => page.value?.settled,
    isBusy,
    now: rounds.now,
    start() {
      isRunning = true;
      grouped.explain();
      const stop = rounds.start();
      return () => {
        isRunning = false;
        stop();
        // Unless it starts again at once.
        queueMicrotask(() => {
          if (!isRunning) drop();
        });
      };
    },
  };
}
