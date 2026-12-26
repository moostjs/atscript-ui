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

/** {@link TableTotals} without the rounds that tell it when to load. */
export interface TotalsPart {
  view: Omit<TableTotals, "refresh" | "start">;
  /** Names what is asked; empty: nothing. */
  key: () => string;
  run: (round: Round | null) => void;
  /** Cancels what is under way. */
  drop: () => void;
  /**
   * `TotalsPage.settled` of the numbers there are, or with a round only if they were loaded for it:
   * another filter may let in more currencies.
   */
  settled: (round?: Round) => readonly string[] | undefined;
  /**
   * Whether numbers for the round are still to come. `isWanted`: the user waits for them, so that
   * they are asked for again when a silent refresh has failed, and an error is shown.
   */
  isComing: (round: Round, isWanted: boolean) => boolean;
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
  const share = requestShareOf(state);
  const { view, key, run, drop } = createTotalsPart(state, options);
  const rounds = createRounds(state, {
    without() {
      const { by, ownFilter } = options();
      return ownFilter === false && by ? (typeof by === "string" ? by : by.field) : undefined;
    },
    also: key,
    isAwaited: () => view.loading.value,
    run,
    drop,
  });
  return {
    ...view,
    refresh() {
      share.refreshes++;
      rounds.now();
    },
    start: () => rounds.start(),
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
  const page = shallowRef<TotalsPage | null>(null);
  const error = shallowRef<Error | null>(null);
  const busy = ref<false | "silent" | "loud">(false);
  let load: { signature: string; abort: AbortController } | undefined;
  let loadedFor: string | undefined;
  /** The round of `page`: after a silent refresh that failed, an older one than in `loadedFor`. */
  let pageRound: string | undefined;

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
    busy.value = false;
  }

  const signatureOf = (round: Round, what: Asked) =>
    [round.signature, what.by?.period && round.clockKey, what.key].join(" ");

  function run(round: Round | null): void {
    const what = asked.value;
    if (round && input.value) grouped.report(input.value);
    if (!round || !what) return clear();
    const signature = signatureOf(round, what);
    if (load?.signature === signature) return;
    // What is under way is for a filter or for totals that were taken back.
    if (loadedFor === signature) drop();
    else void ask(what, round, signature);
  }

  async function ask(what: Asked, round: Round, signature: string): Promise<void> {
    drop();
    const silent = round.silent && page.value !== null;
    const mine = { signature, abort: new AbortController() };
    load = mine;
    busy.value = silent ? "silent" : "loud";
    const { totals, by, sort, limit } = what;
    const { scope, clock, epoch } = round;
    let next: TotalsPage | null = null;
    let failure: Error | null = null;
    try {
      next = await loadTotals(
        state.tableDef.value!,
        { scope, totals, by, sort, limit, clock },
        (query) => share.ask(query, { epoch, silent, isInner: false, signal: mine.abort.signal }),
      );
    } catch (err) {
      failure = toError(err);
    }
    if (load !== mine) return;
    load = undefined;
    loadedFor = signature;
    // After a silent refresh that failed the numbers stay.
    if (next || busy.value === "loud") {
      page.value = next;
      pageRound = round.signature;
      error.value = failure;
    }
    if (next && by) texts.load(by, next.groups);
    busy.value = false;
    onLanded?.();
  }

  const loading = computed(() => grouped.waiting.value || busy.value === "loud");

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

  const view: TotalsPart["view"] = {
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
  };
  return {
    view,
    key: () => asked.value?.key ?? "",
    run,
    drop,
    settled: (round) => (round && round.signature !== pageRound ? undefined : page.value?.settled),
    isComing(round, isWanted) {
      if (load) {
        if (isWanted) busy.value = "loud";
        return true;
      }
      const what = asked.value;
      if (!isWanted || !what || !page.value || pageRound === round.signature) return false;
      void ask(what, { ...round, silent: false }, signatureOf(round, what));
      return true;
    },
  };
}
