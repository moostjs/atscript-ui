import { mergeFilters, type ColumnDef } from "@atscript/ui";
import {
  changePercent,
  changeText,
  chartNumber,
  comparePeriods,
  dayText,
  DEV,
  filledFilterCount,
  filterExprFields,
  hasRanges,
  columnFilterConditions,
  largeText,
  lastMonths,
  loadFirstDay,
  loadTotals,
  measureRefs,
  monthText,
  periodRange,
  periodText,
  rangesOfConditions,
  rangesOfFilter,
  reckoningOf,
  ROW_COUNT,
  selectionSignature,
  sparkLine,
  targetPercent,
  timeFilter,
  timeKindOf,
  totalKey,
  totalMeasure,
  totalText,
  untilFilter,
  type ComparedPeriods,
  type FieldFilters,
  type GroupingTotal,
  type NoPeriodBefore,
  type PeriodClock,
  type PeriodCompare,
  type SelectionQuery,
  type TableGroupingInput,
  type TimeRanges,
  type TotalEntry,
  type TotalsPage,
} from "@atscript/ui-table";
import { oldestOf } from "../../network";
import { computed, shallowRef, watch, type ComputedRef, type Unit } from "../../reactivity";
import { startUnits } from "../../units";
import { infoOf, statusWords, type UiStatusAnswer, type UiStatusInfo } from "../status";
import type { ReactiveTableState } from "../types";
import { filterOn } from "./choices";
import { createLoader, createLoads, orUnknown, type Asked, type Loader } from "./loader";
import {
  pickRef,
  tableRefOf,
  type Ask,
  type ChartRef,
  type FoundRefs,
  type RefChoice,
  type TableRef,
} from "./refs";
import { roundOf, type Round } from "./rounds";
import { createSearchNote, type BusyNotePart, type SearchNotePart } from "./search-note";
import { createGroupingTexts, totalOf } from "./texts";

/** What a tile knows about its number. Amounts are in the main unit of their currency: euros, not cents. */
export interface KpiJudged {
  value: number;
  /** The number of the period before; `null` for none. */
  before: number | null;
  /** The change as a part of `before`: `0.032`; `null` when that is nothing, or below zero. */
  change: number | null;
  /** The answer of the tile's `target`. */
  target: number | undefined;
}

/** What a target is asked for: a target for all sales is none for a part of them. */
export interface KpiTargetFor {
  /** The currency the tiles show now; `undefined` for a number without one. */
  currency: string | undefined;
  unit: string | undefined;
  /**
   * The period of the number in milliseconds, `end` being the first moment after it: a running period
   * ends now, one of days with today. `undefined` without a single period: `isPeriodKnown` says whether that is all time.
   */
  start: number | undefined;
  end: number | undefined;
  /**
   * The tiles know which time the number covers: from `start` to `end`, or without them all of it.
   * `false` for several periods or one that is open or cut, and without a date as soon as
   * anything is filtered, as that may be a month. A target has no verdict by `better` then.
   */
  isPeriodKnown: boolean;
  /** What the user has filtered, by field; a click in a chart is a filter, too. */
  filters: FieldFilters;
  /** What the user has searched for; `""` for nothing. */
  search: string;
  /**
   * Conditions of an address limit the rows that are no filter of one field, so that they are not in
   * `filters`; a second bound on the date is none, as it is in `start` and `end`. The `forceFilters` of the page itself do not count.
   */
  hasOtherConditions: boolean;
}

/** One key figure. */
export interface KpiTile {
  /** A field alone takes its own total. */
  total: string | GroupingTotal;
  /** In place of the label of the field. */
  label?: string | undefined;
  /**
   * Which way is good. Without it a change has no verdict, and stays grey; so does the part of a
   * target while the period is not known (`KpiTargetFor.isPeriodKnown`).
   */
  better?: "more" | "less" | undefined;
  /** Worse by up to this part is a warning, by more an error: `0.05` by default. */
  tolerance?: number | undefined;
  /** The verdict of the page, in place of `better` and `tolerance`; also while no period is known. */
  status?: ((of: KpiJudged) => UiStatusAnswer) | undefined;
  /** What the number should be. Without an answer the tile compares with the period before. */
  target?: ((of: KpiTargetFor) => number | null | undefined) | undefined;
}

export interface TableKpisOptions {
  tiles: readonly KpiTile[];
  /**
   * The date to compare by: a timestamp, or a date as text (`string.day`, `string.isoDate`). Default:
   * the only timestamp, of several the only one the table can be grouped by; without any the same of
   * the dates as text.
   */
  date?: string | undefined;
  /** `"year"`: the same days last year, `"before"`: the period before, `false`: nothing. */
  compare: PeriodCompare;
  /** The total of the chosen tile. */
  total?: string | GroupingTotal | undefined;
}

/** What stands behind the number of a tile: a change, or a part of the target. */
export interface KpiChange {
  /** `+3.2%`, `96%` of a target, `+€1,234.00` from zero or less; empty when there is only a `note`. */
  text: string;
  /** With its word for a screen reader. `undefined`: no verdict, a grey badge without an icon. */
  status: Required<UiStatusInfo> | undefined;
  /** `from €293,051`, `of the target €313,000`, `nothing before`. */
  note: string;
}

export interface KpiLinePoint {
  /** The first day of the month. */
  key: string;
  /** In percent of the line, from its left and its top edge. */
  x: number;
  y: number;
  /** `Oct 2025: €24,310` */
  text: string;
}

/** The last months of a tile, for `viewBox="0 0 100 100"` without a kept ratio. */
export interface KpiLine {
  path: string;
  /** From the line down to zero. */
  area: string;
  /** The months with a value. */
  points: KpiLinePoint[];
  /** The last one of them, which has the dot. */
  end: KpiLinePoint;
}

/** A tile as finished texts. Until the table knows its fields only what the page has written. */
export interface Kpi {
  /** The same before and after that: by what the page has written as `total`. */
  key: string;
  /** The `total` of the tile as the page has written it: what a click on it gives back. */
  asked: string | GroupingTotal;
  total: GroupingTotal;
  /** `undefined` for the number of rows. */
  column: ColumnDef | undefined;
  /** "Revenue", "Average price". Empty while the fields are not known, unless the page has one. */
  label: string;
  /**
   * Beside the label: `EUR`; for a number of rows `all currencies`, or by a filter on the currency
   * those it has left, `EUR, USD`. Empty while the table has a single one, and for many names.
   */
  refText: string;
  /** The large number: `€302,290`, and "–" for none. Empty before the first. */
  text: string;
  /** In full: `€302,290.15`. */
  exact: string;
  /** In the main unit of a currency; `null` for none. */
  value: number | null;
  before: number | null;
  target: number | undefined;
  /** `undefined`: nothing to compare with, or not yet. */
  change: KpiChange | undefined;
  /** `undefined`: less than two months with a value, or not yet. */
  line: KpiLine | undefined;
  /** It is the `total` of the options. */
  isChosen: boolean;
  /** Its number has not come yet, or the change, or the line. */
  loading: { number: boolean; change: boolean; line: boolean };
}

/** Why nothing is compared: also another filter that cuts a period, no rows before, or not enough of them. */
export type KpiWhyNot = NoPeriodBefore | "other" | "nothing" | "begins";

/** What the line above the tiles says. */
export interface KpiPeriod {
  /** `1 Jan – 9 Oct 2026`, `All time.` */
  text: string;
  /** `compared with 1 Jan – 9 Oct 2025.`, or why nothing is compared. */
  note: string;
  /** `Lines: Oct 2025 – Sep 2026.` */
  lines: string;
  why: KpiWhyNot | undefined;
}

export interface KpiRef extends ChartRef {
  /** No row has it now: it stays in its place, and cannot be chosen. */
  isDisabled: boolean;
}

/** The switch between the currencies, or between units, for the tiles and all charts of the table. */
export interface KpiSwitch {
  key: string;
  /** The label of the field: "Currency". */
  label: string;
  /** Those of the most rows first. */
  refs: KpiRef[];
  /** The one that is shown. */
  ref: string | undefined;
  /** So many that they are better a list than buttons. */
  isList: boolean;
  set: (value: string) => void;
}

/** All of the tiles but their elements. */
export interface TableKpis extends Unit, SearchNotePart, BusyNotePart {
  /** Without those whose field this user may not see, once the table knows its fields. */
  tiles: ComputedRef<Kpi[]>;
  /** `undefined` before the first numbers, and without a date to compare by. */
  period: ComputedRef<KpiPeriod | undefined>;
  /** One per field with more than one currency or unit: as a rule one or none. */
  switches: ComputedRef<KpiSwitch[]>;
  /**
   * The tiles have a line, or a place for it. `false` where the server has no groups by month, or
   * the date is one as text: it never comes then.
   */
  hasLines: ComputedRef<boolean>;
  /**
   * The line above the tiles has something to say, or may have: a period or a switch. `false` as soon
   * as it is known that it never will, whatever the user filters.
   */
  hasHead: ComputedRef<boolean>;
  /** Also before the first numbers. Not during a silent refresh. */
  loading: ComputedRef<boolean>;
  /** The numbers there are will be replaced: newer ones are on their way. */
  outdated: ComputedRef<boolean>;
  /** Why there are no numbers; `refresh` asks again. */
  error: ComputedRef<Error | null>;
  /** There is nothing to show: this user may not see any of the totals. */
  hasNothing: ComputedRef<boolean>;
  refresh: () => void;
}

const MONTHS = 12;
const MAX_BUTTONS = 5;
/** So many letters of currencies fit beside the name of a tile: as many as "all currencies" has. */
const MAX_NAMES = 14;
const TOLERANCE = 0.05;
/** Less is said as "no change". */
const NO_CHANGE = 0.005;
/** 95 of 100 is a little more than 0.05 less. */
const ROUNDING = 1e-9;
/** So much of the period before may lie before the first data. */
const MISSING = 0.05;

interface AskedKpis extends Asked {
  totals: GroupingTotal[];
  choices: TableRef[];
  date: string | undefined;
  compare: PeriodCompare;
  hasLine: boolean;
}

type TemporalPeriod = TimeRanges[number];

/** What one round asks for. Of all parts it has the same now. */
interface Plan {
  what: AskedKpis;
  clock: PeriodClock;
  chosen: Pick<KpiTargetFor, "filters" | "search" | "hasOtherConditions">;
  isPeriodKnown: boolean;
  /** On the clock of the column: see `reckoningOf`. */
  compared: ComparedPeriods;
  /** The present one of them for the page, in moments. */
  period?: TemporalPeriod;
  why: KpiWhyNot | undefined;
  /** For "until": the end of a filter without a beginning. */
  until?: number;
  /** For "from": the beginning of one that is still to come. */
  from?: number;
  months?: string[];
  now: Round;
  before?: Round;
  line?: Round;
}

type FoundByChoice = ReadonlyMap<TableRef, FoundRefs>;

/** The numbers, and the currencies found for the same rows. */
interface NowPage {
  totals: TotalsPage;
  found: FoundByChoice;
}

interface BeforePage {
  totals: TotalsPage;
  /** The data begin when a good part of this period is over already. */
  isLate: boolean;
  /** The day of the first row of all, where the database can tell. */
  firstDay?: string;
}

/** What is shown: parts that belong together, each one or `undefined` until it has come. */
interface View {
  plan: Plan;
  now: TotalsPage;
  before?: BeforePage;
  line?: TotalsPage;
}

/** The tiles with the key figures of a table: numbers, what they are compared with, and their line. */
export function createTableKpis(
  state: ReactiveTableState,
  options: () => TableKpisOptions,
): TableKpis {
  const { grouped } = state;
  const texts = createGroupingTexts(state);
  const { t } = texts;
  const columnOf = (path: string): ColumnDef | undefined =>
    state.tableDef.value?.columns.find((c) => c.path === path);

  // ── What is asked ───────────────────────────────────────────

  /** The table has not told its fields yet, or could not. */
  const isUnknown = computed(() => grouped.isOn.value && !state.grouping.value);

  /** All tiles of the page. A key says what the page has written: the fields do not change it. */
  const written = computed(() => {
    const keys = new Set<string>();
    return options().tiles.map((tile, i) => {
      const id = typeof tile.total === "string" ? tile.total : totalKey(tile.total);
      const key = keys.has(id) ? `${id} ${i}` : id;
      keys.add(key);
      return { key, tile, total: totalOf(state, tile.total) };
    });
  });
  /** Those this user can have. */
  const tilesAsked = computed(() =>
    written.value.flatMap((one) => {
      const [total] = grouped.resolve({ by: [], totals: [one.total] }).totals;
      return total ? [{ ...one, total }] : [];
    }),
  );
  const refFieldsOf = ({ field }: GroupingTotal): string[] => {
    const column = columnOf(field);
    return column ? measureRefs(column) : [];
  };
  const choiceOf = (total: GroupingTotal): TableRef | undefined => {
    const fields = refFieldsOf(total);
    return fields.length > 0 ? tableRefOf(state, fields) : undefined;
  };

  /** What a period can be read from and asked for: it needs a filter by a range, but no groups by month. */
  const times = () =>
    (state.tableDef.value?.columns ?? []).filter(
      (c) => timeKindOf(c) && columnFilterConditions(c).includes("bw"),
    );
  /** The fields to choose from: timestamps, and only without any of them dates as text. */
  const candidates = (): ColumnDef[] => {
    const all = times();
    const timestamps = all.filter((c) => c.valueKind === "timestamp");
    const from = timestamps.length > 0 ? timestamps : all;
    const marked = from.filter((c) => c.dimension);
    return marked.length > 0 ? marked : from;
  };
  const dateNow = (): ColumnDef | undefined => {
    const { date } = options();
    if (date !== undefined) return times().find((c) => c.path === date);
    const from = candidates();
    return from.length === 1 ? from[0] : undefined;
  };

  const input = computed<TableGroupingInput>(() => ({
    by: [],
    totals: written.value.map(({ total }) => total),
  }));

  const asked = computed<AskedKpis | null>(() => {
    if (!state.grouping.value || tilesAsked.value.length === 0) return null;
    const totals = new Map(tilesAsked.value.map(({ total }) => [totalKey(total), total]));
    const choices = new Set<TableRef>();
    for (const total of totals.values()) {
      const choice = choiceOf(total);
      if (choice) choices.add(choice);
    }
    const date = dateNow()?.path;
    const { compare } = options();
    const byMonth = date && grouped.resolve({ by: [{ field: date, period: "month" }], totals: [] });
    return {
      totals: [...totals.values()],
      choices: [...choices],
      date,
      compare,
      hasLine: !!byMonth && byMonth.by[0]?.period === "month",
      hasPeriods: true,
      // The same filter may be one of the user or of the app: the first day and the switch go by that.
      key: JSON.stringify([
        [...totals.keys()].toSorted(),
        date,
        selectionSignature(grouped.base()),
      ]),
    };
  });

  let isTold = false;
  /** Tells a developer, once, why nothing can be compared. */
  function explain(): void {
    if (!DEV || isTold || asked.value?.date || options().compare === false) return;
    isTold = true;
    const { date } = options();
    const why =
      date === undefined
        ? candidates().length > 1
          ? `the table has ${candidates().length} dates to filter by: name one as \`date\``
          : "the table has no date to filter by"
        : `"${date}" is no date or timestamp of the table, or has no filter`;
    console.warn(`[atscript-ui] The key figures are compared with nothing: ${why}.`);
  }

  // ── Loading ─────────────────────────────────────────────────

  const plan = shallowRef<Plan | null>(null);
  const view = shallowRef<View | null>(null);
  /**
   * The currencies of `view`: they change with its numbers, never before. After an error they stay,
   * and so does the switch.
   */
  const known = shallowRef<FoundByChoice>(new Map());
  const refOf = (choice: TableRef): RefChoice | undefined => {
    const found = known.value.get(choice);
    return found && pickRef(found, choice.asked.value);
  };

  /** One clock reading for the same rows: time goes on, and nothing loads for that. */
  let read: { key: string; now: number } | undefined;
  function readClock({ signature, clockKey }: Round): number {
    const key = `${signature} ${clockKey}`;
    if (read?.key !== key) read = { key, now: Date.now() };
    return read.now;
  }

  function planOf(what: AskedKpis, round: Round): Plan {
    const { date, compare, hasLine } = what;
    const chosen = {
      filters: state.filters.value,
      search: round.scope.search ?? "",
      hasOtherConditions: state.residualFilters.value.length > 0,
    };
    const column = date === undefined ? undefined : columnOf(date);
    if (!column) {
      const isAll =
        filledFilterCount(chosen.filters) === 0 && !chosen.search && !chosen.hasOtherConditions;
      const { clock } = round;
      return {
        what,
        clock,
        chosen,
        now: round,
        compared: {},
        why: undefined,
        isPeriodKnown: isAll,
      };
    }

    const wall = { ...round.clock, now: readClock(round) };
    const { clock, end, momentOf } = reckoningOf(column, wall);
    const { conditions } = filterOn(state, column.path);
    /** Of an address: a second bound on the date is one, as no filter of a field can hold both. */
    const residual = state.residualFilters.value;
    const onDate = residual.filter((expr) =>
      filterExprFields(expr).every((field) => field === column.path),
    );
    const both = onDate.length > 0 && rangesOfConditions(column, conditions, wall, onDate);
    const ranges = both || rangesOfConditions(column, conditions, wall);
    /** The rows of all times: what the user has chosen of the date is taken out. */
    const always = both ? grouped.scope(column.path) : grouped.scope(column.path, []);
    const others = both ? residual.filter((expr) => !onDate.includes(expr)) : residual;
    /** What other filters let through: `forceFilters`, and those of the address. */
    const allowed = rangesOfFilter(always.filter, column.path, timeKindOf(column));
    const isInside = (period: TemporalPeriod) => !!allowed && hasRanges(allowed, [period]);
    const compared = comparePeriods(ranges, compare, { ...clock, now: end });
    const roundFor = (period: TemporalPeriod): Round => {
      const time = timeFilter(column, period);
      const scope: SelectionQuery = { ...always, filter: mergeFilters(always.filter, time) };
      return { ...round, ...roundOf(scope, round.epoch) };
    };
    const last = hasLine ? lastMonths(MONTHS, clock, compared.now) : undefined;
    // A month that is cut would look like a bad one.
    const months = last && isInside(last.range) ? last : undefined;
    const { before } = compared;
    const isCut = !!before && !(isInside(compared.now!) && isInside(before));
    // "All time" is all that the app has on this page, but not all that the user has left.
    const isOwnLimit =
      compared.why === "all" && others.some((expr) => filterExprFields(expr).includes(column.path));
    return {
      what,
      clock,
      chosen: { ...chosen, hasOtherConditions: others.length > 0 },
      period: compared.now && {
        start: momentOf(compared.now.start),
        end: momentOf(compared.now.end),
      },
      compared,
      why: isCut || isOwnLimit ? "other" : compared.why,
      isPeriodKnown: compared.now ? isInside(compared.now) : compared.why === "all" && !isOwnLimit,
      until: ranges?.at(-1)?.end,
      from: ranges?.[0]?.start,
      now: compared.isRunning ? roundFor(compared.now!) : round,
      before: before && !isCut ? roundFor(before) : undefined,
      months: months?.labels,
      line: months && roundFor(months.range),
    };
  }

  const nowPart = createLoader<AskedKpis, NowPage>(state, {
    asked: () => asked.value,
    async load({ totals, choices }, { scope, clock, epoch }, ask) {
      const [page, ...found] = await Promise.all([
        loadTotals(state.tableDef.value!, { scope, totals, clock }, ask),
        ...choices.map(async (choice) => [choice, await choice.find(epoch, ask)] as const),
      ]);
      return { totals: page, found: new Map(found) };
    },
    onLanded: publish,
  });
  const beforePart = createLoader<AskedKpis, BeforePage>(state, {
    asked: () => (plan.value?.before ? asked.value : null),
    async load(what, round, ask) {
      const { start, end } = plan.value!.compared.before!;
      const [totals, begin] = await Promise.all([
        loadTotals(state.tableDef.value!, { ...round, totals: what.totals }, ask),
        beginOf(what, start + (end - start) * MISSING, round, ask),
      ]);
      return { totals, ...begin };
    },
    onLanded: publish,
  });
  const linePart = createLoader<AskedKpis, TotalsPage>(state, {
    asked: () => (plan.value?.line ? asked.value : null),
    load: ({ totals, date }, { scope, clock }, ask) =>
      loadTotals(
        state.tableDef.value!,
        { scope, totals, by: { field: date!, period: "month" }, limit: MONTHS, clock },
        ask,
      ),
    onLanded: publish,
  });
  const parts = [nowPart, beforePart, linePart];

  /**
   * What is known of the first row, for all filters of the user: its day, or without `first` and
   * `last` a time by which there were rows.
   */
  let begin: { key: string; day?: string; before?: number } | undefined;

  /** Whether the data of the table, whatever the user filters, begin after `latest`. */
  async function beginOf(
    { totals, date }: AskedKpis,
    latest: number,
    { clockKey, epoch }: Round,
    ask: Ask,
  ): Promise<Pick<BeforePage, "isLate" | "firstDay">> {
    const source = state.tableDef.value!;
    const { clock } = plan.value!;
    const base = grouped.base();
    // Of these rows, and the day in this zone.
    const key = [roundOf(base, epoch).signature, clockKey, date].join(" ");
    const known = begin?.key === key ? begin : undefined;
    const column = columnOf(date!)!;
    // The server reads the first one only of a field that has a mark.
    if (source.totals?.firstLast && (column.dimension || column.measure)) {
      const by = { field: date! };
      const day = known ? known.day : await loadFirstDay(source, { scope: base, by, clock }, ask);
      begin = { key, day };
      return { isLate: !!day && periodRange(day, "day", clock).start > latest, firstDay: day };
    }
    if (known?.before !== undefined && known.before <= latest) return { isLate: false };
    const until = untilFilter(column, latest);
    const scope = { ...base, filter: mergeFilters(base.filter, until) };
    const count = grouped.resolve({ by: [], totals: [ROW_COUNT] }).totals;
    const asked = count.length > 0 ? count : totals;
    const isLate = !hasNumbers(await loadTotals(source, { scope, totals: asked, clock }, ask));
    if (!isLate) begin = { key, before: latest };
    return { isLate };
  }

  const error = orUnknown(state, () => parts.find((part) => part.error.value)?.error.value ?? null);
  const isAnyLoading = computed(() => parts.some((part) => part.loading.value));

  /**
   * Shows what has come, and only what belongs together: an old number is never compared with a new
   * one. A number does not wait for its change and its line; but in a silent refresh they all come at
   * once, so that nothing goes and comes back.
   */
  function publish(): void {
    const next = plan.value;
    if (!next || error.value) {
      view.value = null;
      return;
    }
    const {
      now,
      before,
      line,
      now: { silent },
    } = next;
    const hasBefore = !!before && beforePart.isOf(before);
    const hasLine = !!line && linePart.isOf(line);
    if (!nowPart.isOf(now) || !nowPart.page.value) return;
    if (silent && ((before && !hasBefore) || (line && !hasLine))) return;
    view.value = {
      plan: next,
      now: nowPart.page.value.totals,
      before: (hasBefore && beforePart.page.value) || undefined,
      line: (hasLine && linePart.page.value) || undefined,
    };
    known.value = nowPart.page.value.found;
  }

  function run(round: Round | null): void {
    const what = asked.value;
    if (round) {
      grouped.report(input.value);
      explain();
    }
    plan.value = round && what ? planOf(what, round) : null;
    if (round) for (const choice of what?.choices ?? []) choice.recall(round.epoch);
    runPart(nowPart, plan.value?.now);
    runPart(beforePart, plan.value?.before);
    runPart(linePart, plan.value?.line);
    publish();
  }

  const loads = createLoads(
    state,
    { run, drop: () => parts.forEach((part) => part.drop()), loading: isAnyLoading },
    {
      also: () => {
        const what = asked.value;
        return JSON.stringify([what?.key, what?.compare, what?.hasLine, what ? null : input.value]);
      },
    },
  );

  // ── What it shows ───────────────────────────────────────────

  /** The first month with rows: the line does not begin before the data do. */
  const months = computed(() => {
    const { plan, line } = view.value ?? {};
    if (!plan?.months || !line) return undefined;
    const groups = new Map(line.groups.map((group) => [group.path[0]!.value, group]));
    const from = plan.months.findIndex((label) => groups.has(label));
    return from < 0 ? undefined : { labels: plan.months, groups, from };
  });

  function lineOf(
    total: GroupingTotal,
    ref: RefChoice | undefined,
    textOf: (entry: TotalEntry) => string,
    numberOf: (entry: TotalEntry) => number | null,
  ): KpiLine | undefined {
    if (!months.value || !hasTotal(view.value!.line!, total)) return undefined;
    const { labels, groups, from } = months.value;
    const entries = labels.map((label, i) => {
      if (i < from) return null;
      const group = groups.get(label);
      const entry = group && entryOf(view.value!.line!, total, ref, group);
      return entry ?? noneOf(total, ref);
    });
    const line = sparkLine(entries.map((entry) => entry && numberOf(entry)));
    if (!line) return undefined;
    const { locale } = state.textOptions.value;
    const points = labels.flatMap((label, i) => {
      const place = line.places[i];
      if (!place) return [];
      const params = { period: monthText(label, locale), total: textOf(entries[i]!) };
      return [{ key: label, ...place, text: t("UI_KPI_LINE_POINT", params) }];
    });
    return { path: line.path, area: line.area, points, end: points.at(-1)! };
  }

  function changeOf(
    tile: KpiTile,
    kpi: Pick<Kpi, "key" | "value" | "before" | "target">,
    total: GroupingTotal,
    ref: RefChoice | undefined,
    minorDigits: number | undefined,
  ): KpiChange | undefined {
    const { value, before, target } = kpi;
    const options = state.textOptions.value;
    const column = columnOf(total.field);
    /** As the server would give it: cents where it stores cents. */
    const entry = (number: number) => ({
      value: minorDigits ? Math.round(number * 10 ** minorDigits) : number,
      refs: ref?.refs,
    });
    const largeOf = (number: number) => largeText(total, column, entry(number), options);
    const change = value !== null && before !== null && before > 0 ? value / before - 1 : null;
    const judge = (gain: number): UiStatusInfo | undefined => {
      const { status, better, tolerance = TOLERANCE } = tile;
      if (status) {
        const of = { value: value!, before, change, target };
        return infoOf(state.askApp(`status of the tile ${kpi.key}`, () => status(of), undefined));
      }
      // A part of the target of a year says nothing about what may be a month.
      if (!better || (target !== undefined && !view.value!.plan.isPeriodKnown)) return undefined;
      const good = better === "more" ? gain : -gain;
      if (target === undefined && Math.abs(gain) < NO_CHANGE) {
        return { status: "neutral", text: t("UI_KPI_NO_CHANGE") };
      }
      if (good >= 0) return { status: "good" };
      return { status: good >= -tolerance - ROUNDING ? "warning" : "error" };
    };
    const said = (text: string, gain: number, note: string): KpiChange => {
      const info = judge(gain);
      const status = info && { status: info.status, text: statusWords(info, t) };
      return { text, status, note };
    };

    if (value !== null && target !== undefined) {
      const part = value / target;
      const note = t("UI_KPI_OF_TARGET", { total: largeOf(target) });
      return said(targetPercent(part, options.locale), part - 1, note);
    }
    if (before === null) return { text: "", status: undefined, note: t("UI_KPI_NOTHING_BEFORE") };
    const note = t("UI_KPI_FROM", { total: largeOf(before) });
    if (value === null) return { text: "", status: undefined, note };
    if (change !== null) return said(changePercent(change, options.locale), change, note);
    // From zero or from a loss: a percentage would say nothing, or the opposite.
    const more = value - before;
    const gain = more === 0 ? 0 : more / Math.abs(before);
    return said(changeText(total, column, entry(more), options), gain, note);
  }

  /** What is compared, once it is known whether there is anything. */
  const comparison = computed<{ isKnown: boolean; why?: KpiWhyNot; begins?: string }>(() => {
    const now = view.value;
    if (!now) return { isKnown: false };
    const { why, before } = now.plan;
    if (why || !before) return { isKnown: true, why };
    if (!now.before) return { isKnown: false };
    const { totals, isLate, firstDay } = now.before;
    if (!hasNumbers(totals)) return { isKnown: true, why: "nothing" };
    if (isLate) return { isKnown: true, why: "begins", begins: firstDay };
    return { isKnown: true };
  });

  const tiles = computed<Kpi[]>(() => {
    const now = view.value;
    const textOptions = state.textOptions.value;
    const { locale } = textOptions;
    const wanted = options().total;
    const chosen = wanted === undefined ? undefined : totalKey(totalOf(state, wanted));
    const several = asked.value?.choices.filter(hasSeveral) ?? [];
    /** What a number without a currency of its own is made of. */
    const mixed = several.find(({ fields }) => isCurrencyField(fields[0]!)) ?? several[0];
    if (isUnknown.value) {
      return written.value.map(({ key, tile, total }) => ({
        ...EMPTY,
        key,
        asked: tile.total,
        total,
        label: tile.label ?? "",
        isChosen: totalKey(total) === chosen,
      }));
    }
    if (grouped.hasNoTotals.value) {
      return tilesAsked.value.map(({ key, tile, total }) => ({
        ...EMPTY,
        key,
        asked: tile.total,
        total,
        column: columnOf(total.field),
        label: tile.label ?? texts.phrase(total),
        text: "–",
        isChosen: totalKey(total) === chosen,
        loading: { number: false, change: false, line: false },
      }));
    }
    return tilesAsked.value.map(({ key, tile, total }) => {
      const column = columnOf(total.field);
      const choice = choiceOf(total);
      const ref = choice && refOf(choice);
      const measure = totalMeasure(total, column, ref?.refs, locale);
      const numberOf = (entry: TotalEntry) => chartNumber(entry.value, measure);
      const largeOf = (entry: TotalEntry) => largeText(total, column, entry, textOptions);

      const found = now ? entryOf(now.now, total, ref) : undefined;
      // Without any row nobody knows the currency.
      const isNoAmount = found === undefined || (choice && !ref);
      const entry = found ?? (isNoAmount ? null : noneOf(total, ref));
      const value = entry && numberOf(entry);
      const isThere = found !== undefined;
      const { isKnown, why } = comparison.value;
      const then = now?.before && entryOf(now.before.totals, total, ref);
      const isCompared = isThere && then !== undefined && isKnown && !why;
      const before = isCompared && then ? numberOf(then) : null;
      const target = isThere ? targetOf(tile, key, now!.plan, measure) : undefined;
      const kpi = { key, value, before, target };
      const hasChange =
        isThere && (target !== undefined ? value !== null : isCompared && !!measure);

      const refText = choice
        ? several.includes(choice)
          ? (ref?.text ?? "")
          : ""
        : mixed
          ? (measure?.currency ?? measure?.unit ?? namesOf(mixed))
          : "";
      return {
        ...kpi,
        asked: tile.total,
        total,
        column,
        label: tile.label ?? texts.phrase(total),
        refText,
        text: isThere ? (entry && largeOf(entry)) || "–" : "",
        exact: isThere ? (entry && totalText(total, column, entry, textOptions)) || "–" : "",
        change: hasChange ? changeOf(tile, kpi, total, ref, measure?.minorDigits) : undefined,
        line: isThere && measure ? lineOf(total, ref, largeOf, numberOf) : undefined,
        isChosen: totalKey(total) === chosen,
        loading: {
          number: !isThere,
          change: isThere && !hasChange && !!now!.plan.before && then === undefined,
          line: isThere && !!now!.plan.line && !(now!.line && hasTotal(now!.line, total)),
        },
      };
    });
  });

  function targetOf(
    { target }: KpiTile,
    key: string,
    { period, chosen, isPeriodKnown }: Plan,
    measure: ReturnType<typeof totalMeasure>,
  ): number | undefined {
    if (!target) return undefined;
    const { start, end } = period ?? {};
    const of = {
      currency: measure?.currency,
      unit: measure?.unit,
      start,
      end,
      isPeriodKnown,
      ...chosen,
    };
    const answer = state.askApp(`target of the tile ${key}`, () => target(of), undefined);
    return typeof answer === "number" && Number.isFinite(answer) && answer > 0 ? answer : undefined;
  }

  /**
   * The currencies in a number that counts the rows of all: "all currencies" is not said beside a
   * filter that has left some of them out.
   */
  function namesOf(choice: TableRef): string {
    const { all, there } = known.value.get(choice)!;
    const filtered = filterExprFields(view.value?.plan.now.scope.filter);
    if (there.size !== 1 && !choice.fields.some((field) => filtered.includes(field))) {
      const isCurrency = isCurrencyField(choice.fields[0]!);
      return t(isCurrency ? "UI_KPI_ALL_CURRENCIES" : "UI_KPI_ALL_UNITS");
    }
    const names = all.flatMap(({ value, text }) => (there.has(value) ? [text] : [])).join(", ");
    return there.size === 1 || names.length <= MAX_NAMES ? names : "";
  }

  const isCurrencyField = (field: string): boolean =>
    !!state.tableDef.value?.columns.some((c) => c.currencyRefField === field);
  const hasSeveral = (choice: TableRef): boolean => (known.value.get(choice)?.all.length ?? 0) > 1;

  const period = computed<KpiPeriod | undefined>(() => {
    const now = view.value;
    if (!now?.plan.what.date) return undefined;
    const { compared, clock, until, from, what } = now.plan;
    const { why, begins } = comparison.value;
    const { locale } = state.textOptions.value;
    const inWords = (range: { start: number; end: number }) =>
      periodText(range, clock, locale, compared.isRunning);
    const isCompared = !why && !!compared.before;

    let text = "";
    if (compared.now) {
      const words = inWords(compared.now);
      text = isCompared ? words : t("UI_KPI_PERIOD", { period: words });
    } else if (compared.why === "all" && why !== "other") text = t("UI_KPI_PERIOD_ALL");
    else if (compared.why === "several") text = t("UI_KPI_PERIOD_SEVERAL");
    else if (compared.why === "open") {
      text = t("UI_KPI_PERIOD_UNTIL", { date: dayText(until! - 1, clock, locale) });
    } else if (compared.why === "ahead") {
      text = t("UI_KPI_PERIOD_FROM", { date: dayText(from!, clock, locale) });
    }

    let note = "";
    if (isCompared) note = t("UI_KPI_COMPARED", { period: inWords(compared.before!) });
    else if (why && what.compare !== false) {
      note = t(why === "begins" && !begins ? "UI_KPI_WHY_BEGINS_LATE" : WHY_TEXTS[why], {
        field: texts.label(what.date!),
        period: compared.before ? inWords(compared.before) : "",
        date: begins ? dayText(periodRange(begins, "day", clock).start, clock, locale) : "",
      });
    }

    let lines = "";
    if (months.value && tiles.value.some((tile) => tile.line)) {
      const { labels, from } = months.value;
      const [start, end] = [labels[from]!, labels.at(-1)!].map((m) =>
        periodRange(m, "month", clock),
      );
      const range = { start: start!.start, end: end!.end };
      lines = t("UI_KPI_LINES", { period: periodText(range, clock, locale) });
    }
    return { text, note, lines, why };
  });

  const switches = computed<KpiSwitch[]>(() =>
    (asked.value?.choices ?? []).filter(hasSeveral).map((choice) => {
      const { all, there } = known.value.get(choice)!;
      const ref = refOf(choice)?.value;
      const isDisabled = (value: string) => value !== ref && !there.has(value);
      return {
        key: choice.key,
        label: choice.fields.map(texts.label).join(" / "),
        refs: all.map(({ value, text }) => ({ value, text, isDisabled: isDisabled(value) })),
        ref,
        isList: all.length > MAX_BUTTONS,
        set(value) {
          if (all.some((one) => one.value === value) && !isDisabled(value)) {
            choice.asked.value = value;
          }
        },
      };
    }),
  );

  const hasNothing = computed(
    () => !!state.tableDef.value && !!state.grouping.value && !asked.value,
  );
  // They stand above the charts and the table, also when they are loaded later.
  const note = createSearchNote(state, {
    place: "head",
    isShown: () => !hasNothing.value,
    age: () => oldestOf(parts.map((part) => part.age.value)),
    isAwaited: () => isAnyLoading.value,
  });
  const { searchNote, clearSearch, offlineNote, busyNote, ...search } = note;

  const loading = nowPart.loading;
  return {
    tiles,
    period,
    switches,
    hasHead: computed(() => {
      const what = asked.value;
      if (!what || what.date) return true;
      // Those of all rows of the page: no filter brings another one.
      return what.choices.some((choice) => !known.value.has(choice) || hasSeveral(choice));
    }),
    hasLines: computed(() => asked.value?.hasLine ?? isUnknown.value),
    loading,
    outdated: computed(() => loading.value && view.value !== null),
    error,
    hasNothing,
    searchNote,
    clearSearch,
    offlineNote,
    busyNote,
    refresh: loads.refresh,
    start: () => startUnits([leading(asked), search, loads]),
  };
}

/** A tile before the table knows its fields. */
const EMPTY = {
  column: undefined,
  refText: "",
  text: "",
  exact: "",
  value: null,
  before: null,
  target: undefined,
  change: undefined,
  line: undefined,
  loading: { number: true, change: true, line: true },
} satisfies Partial<Kpi>;

function runPart({ run, isComing }: Loader<unknown>, round: Round | undefined): void {
  run(round ?? null);
  // A silent refresh of it may have failed: with another comparison the user waits for it.
  if (round && !round.silent) isComing(round, true);
}

/** Tells the charts that the switch for these currencies is here. */
const leading = (asked: ComputedRef<AskedKpis | null>): Unit => ({
  start() {
    let led: TableRef[] = [];
    const lead = (next: TableRef[]) => {
      for (const { leaders } of next) leaders.value++;
      for (const { leaders } of led) leaders.value--;
      led = next;
    };
    const stop = watch(
      () => asked.value?.choices ?? [],
      (next) => {
        const isSame = next.length === led.length && next.every((one) => led.includes(one));
        if (!isSame) lead(next);
      },
      // Before the charts ask: they do not look for a currency of their own then.
      { immediate: true, flush: "sync" },
    );
    return () => {
      stop();
      lead([]);
    };
  },
});

const WHY_TEXTS: Record<KpiWhyNot, string> = {
  all: "UI_KPI_WHY_ALL",
  open: "UI_KPI_WHY_OPEN",
  several: "UI_KPI_WHY_SEVERAL",
  unclear: "UI_KPI_WHY_UNCLEAR",
  ahead: "UI_KPI_WHY_AHEAD",
  other: "UI_KPI_WHY_OTHER",
  nothing: "UI_KPI_WHY_NOTHING",
  begins: "UI_KPI_WHY_BEGINS",
};

/** Of no rows a sum and a number of rows are 0; an average, the least and the greatest are nothing. */
const noneOf = ({ fn }: GroupingTotal, ref: RefChoice | undefined): TotalEntry | null =>
  ["sum", "count", "countDistinct"].includes(fn)
    ? { value: 0, ...(ref && { refs: ref.refs }) }
    : null;

/** The total of a page in the currency that is shown; `undefined` when the page does not have it. */
function entryOf(
  page: TotalsPage,
  total: GroupingTotal,
  ref: RefChoice | undefined,
  group = page.groups[0],
): TotalEntry | null | undefined {
  const entries = group?.totals[totalKey(total)];
  if (!entries) return undefined;
  const entry = ref
    ? entries.find(({ refs }) =>
        Object.entries(ref.refs).every(([field, value]) => (refs?.[field] ?? null) === value),
      )
    : entries[0];
  return (entry?.value ?? null) === null ? null : entry;
}

/** A tile that has just been added is not in the numbers of before. */
const hasTotal = ({ groups }: TotalsPage, total: GroupingTotal): boolean =>
  groups.length === 0 || totalKey(total) in groups[0]!.totals;

/** Whether any total has something, in any currency. A number of no rows is nothing. */
const hasNumbers = (page: TotalsPage): boolean =>
  Object.entries(page.groups[0]?.totals ?? {}).some(([key, entries]) =>
    entries.some(({ value }) =>
      key.startsWith("count") ? Number(value) > 0 : (value ?? null) !== null,
    ),
  );

/** The month nearest to the pointer, for a line; none for a finger, which scrolls. */
export function kpiPointAt(
  line: KpiLine | undefined,
  { clientX, currentTarget, pointerType }: PointerEvent,
): KpiLinePoint | undefined {
  if (!line || pointerType === "touch" || !(currentTarget instanceof Element)) return undefined;
  const { left, width } = currentTarget.getBoundingClientRect();
  const x = ((clientX - left) / width) * 100;
  return line.points.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
}
