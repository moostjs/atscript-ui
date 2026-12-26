import { mergeFilters, str, type ColumnDef, type PeriodUnit, type TotalFn } from "@atscript/ui";
import {
  ALL_TIME,
  chartNumber,
  chartScale,
  chartTrend,
  changeText,
  chosenValues,
  commonRanges,
  DEV,
  groupFilter,
  groupKey,
  hasRanges,
  isOnePeriod,
  isSameValue,
  loadPeriods,
  loadRefs,
  loadTopGroups,
  measureRefs,
  onlyValueOf,
  partText,
  periodRange,
  periodWeekStart,
  periodZone,
  rangeConditions,
  rangesOfConditions,
  sameConditions,
  selectionSignature,
  sumOfValues,
  tickText,
  totalKey,
  totalMeasure,
  totalText,
  valueConditions,
  type ChartTrendLine,
  type FilterCondition,
  type GroupingField,
  type GroupingTotal,
  type TableGroupingInput,
  type TimeRanges,
  type TotalEntry,
  type TotalsGroup,
} from "@atscript/ui-table";
import { bucketLabel } from "@uniqu/core";
import {
  computed,
  shallowRef,
  watch,
  type ComputedRef,
  type ShallowRef,
  type Unit,
} from "../../reactivity";
import { startUnits } from "../../units";
import type { ReactiveTableState } from "../types";
import { choicesOf, filterOn, NO_CONDITIONS, type Choice } from "./choices";
import { createLoader, createLoads, type Asked } from "./loader";
import { requestShareOf } from "./request-share";
import { clockKeyOf, pageSizeOf, roundOf, type Round } from "./rounds";
import { createGroupingTexts } from "./texts";

export type ChartType = "bars" | "columns" | "line" | "donut" | "pie";

export interface TableChartOptions {
  /** One point per value of this field; a timestamp alone takes the period of its column. */
  by: string | GroupingField;
  /** What the points show: a field alone takes its own total. Default: the first of the grouping. */
  total?: string | GroupingTotal | undefined;
  /**
   * How it is drawn: columns for a period, else bars. The field alone decides which points there are:
   * periods in the order of time, values with the largest first. A line needs a period; a donut and a
   * pie need values, and a total whose parts add up. Else it is drawn as one of the first two.
   */
  type?: ChartType | undefined;
  /** With periods as columns or as a line: the straight line nearest to them. */
  trend?: boolean | undefined;
  /**
   * How many values before "Others": 10 by default, in a donut and a pie 5, and there 8 at most. A
   * chart by a period shows 60 periods at most.
   */
  limit?: number | undefined;
  /** In place of the title. */
  label?: string | undefined;
}

export interface ChartPoint {
  key: string;
  /** The value, `null` for the rows without one; for a period its first day. */
  value: unknown;
  text: string;
  /** The amount in full, or "no value". */
  label: string;
  /** The number the bar is drawn with, in the main unit of a currency; `null` for no value. */
  size: number | null;
  /** The smaller end of the bar in percent of the axis, from the left or from below. */
  start: number;
  /** The length of the bar in percent of the axis. */
  share: number;
  /** The filter of the table lets all its rows through, by a choice in this chart or elsewhere. */
  isChosen: boolean;
  /** All values without a point of their own. */
  isRest: boolean;
  /** The rows without a value, or with an empty text. */
  isEmptyGroup: boolean;
  canChoose: boolean;
  /** In percent of all points together, not rounded; `null` where they are no parts of a whole. */
  part: number | null;
  /** `44%`, `<1%` */
  partText: string;
  /** The value as the server gave it, 0 for a period without rows; missing when there is none. */
  entry: TotalEntry | undefined;
}

export interface ChartTick {
  value: number;
  /** `€1.2M` */
  text: string;
  /** In percent of the axis. */
  place: number;
}

/** The straight line nearest to the periods. The one that is not over yet does not count in it. */
export interface ChartTrend extends ChartTrendLine {
  /** "Trend: +€1,234.00 per month" */
  label: string;
}

/** All points together. */
export interface ChartWhole {
  value: number;
  /** In full, as the label of a point. */
  label: string;
}

/** A currency or a unit, or both, that the chart can show. */
export interface ChartRef {
  value: string;
  text: string;
}

/** All of a chart but its elements. */
export interface TableChart extends Unit {
  /** What is drawn, which can be another one than asked for. It changes together with the points. */
  type: ComputedRef<ChartType>;
  points: ComputedRef<ChartPoint[]>;
  /**
   * So many points to keep the height of, for bars below each other: the most there were since this
   * total by this field is shown. With a filter elsewhere there may be fewer, and nothing moves.
   */
  pointCount: ComputedRef<number>;
  trend: ComputedRef<ChartTrend | undefined>;
  /** Missing where the points are no parts of a whole: averages, amounts below zero. */
  whole: ComputedRef<ChartWhole | undefined>;
  /** Round numbers, zero among them, for columns and a line. The axis of bars ends at the longest. */
  ticks: ComputedRef<ChartTick[]>;
  /** The place of zero in percent of the axis. */
  zero: ComputedRef<number>;
  /** Filters the table by a point; the one that is chosen already is taken back. */
  choose: (point: Pick<ChartPoint, "key">) => void;
  /** Takes the choice back. */
  clear: () => void;
  /** The filter of the table chooses values of this chart, also some without a point. */
  hasChoice: ComputedRef<boolean>;
  /** The currencies or units there are, those of the most rows first; empty for a plain number. */
  refs: ComputedRef<ChartRef[]>;
  /** The one that is shown. */
  ref: ComputedRef<string | undefined>;
  setRef: (value: string) => void;
  /** The label of the field that holds the currency or unit. */
  refLabel: ComputedRef<string>;
  /** "Revenue by country", "Revenue by week". */
  title: ComputedRef<string>;
  /** The period in use, which can be longer than the one asked for. */
  period: ComputedRef<PeriodUnit | undefined>;
  /** There are older periods than the first one here: too many even by the longest period. */
  more: ComputedRef<boolean>;
  /** Also before the first numbers. Not during a silent refresh. */
  loading: ComputedRef<boolean>;
  /** The points there are will be replaced: newer ones are on their way. */
  outdated: ComputedRef<boolean>;
  /** Why there are no points; `refresh` asks again. */
  error: ShallowRef<Error | null>;
  /** It has loaded, and no row matches. */
  isEmpty: ComputedRef<boolean>;
  /** There is nothing to draw: this user may not see `by` or `total`, or no total is chosen. */
  hasNothing: ComputedRef<boolean>;
  refresh: () => void;
}

const DEFAULT_LIMIT = 10;
/** More slices nobody tells apart. */
const DEFAULT_SLICES = 5;
const MAX_SLICES = 8;
const MAX_PERIODS = 60;
/** Periods found for other filters. */
const MAX_KEPT = 50;

interface AskedChart extends Asked {
  by: GroupingField;
  total: GroupingTotal;
  /** Without what only the numbers can rule out. */
  type: ChartType;
  limit: number;
  /** So many points at most, beside "Others". */
  max?: number;
  /** The fields with the currency and the unit of the total. */
  refFields: string[];
}

interface RefChoice extends ChartRef {
  refs: Record<string, unknown>;
}

interface ChartPage {
  what: AskedChart;
  groups: readonly TotalsGroup[];
  rest?: TotalsGroup;
  period?: PeriodUnit;
  /** With a period: all from the first to the last one. */
  labels?: readonly string[];
  hasGaps?: boolean;
  /** When it was loaded. */
  now: number;
  more: boolean;
  refs: RefChoice[];
  ref?: RefChoice;
}

/** The user's filter on the field of a chart. */
interface OwnFilter {
  /** It chooses points, and does not limit the chart: the others stay. */
  isChoice: boolean;
  /** What limits the chart: this filter, or for a choice the one of before it. */
  limits: readonly FilterCondition[];
  /** The chosen values, or the chosen time. */
  values?: readonly unknown[];
  times?: TimeRanges;
}

const withEntry = <K, V>(map: ReadonlyMap<K, V>, key: K, value: V | undefined): Map<K, V> => {
  const next = new Map(map);
  if (value === undefined) next.delete(key);
  else next.set(key, value);
  return next;
};

const periodKey = (
  scope: string,
  clock: string,
  { field, period }: GroupingField,
  ref: string | undefined,
) => JSON.stringify([scope, clock, field, period, ref]);

/** The chart of one total by one field: its points as finished texts and places, and the filter a click sets. */
export function createTableChart(
  state: ReactiveTableState,
  options: () => TableChartOptions,
): TableChart {
  const { grouped } = state;
  const share = requestShareOf(state);
  const texts = createGroupingTexts(state);
  const chosen = choicesOf(state);
  /** The currency the user has switched to. */
  const askedRef = shallowRef<string>();
  /** The first one shown: without a switch of the user the chart comes back to it. */
  let firstRef: string | undefined;
  /** The one of the numbers there are, or on their way. */
  const currentRef = shallowRef<string>();
  /** The most points there were, and what they were of. */
  const most = shallowRef({ key: "", count: 0 });
  /** The longer periods that were needed, by {@link periodKey}. */
  const periods = shallowRef<ReadonlyMap<string, PeriodUnit>>(new Map());

  const columnOf = (path: string): ColumnDef | undefined =>
    state.tableDef.value?.columns.find((c) => c.path === path);

  // ── What is asked ───────────────────────────────────────────

  const input = computed<TableGroupingInput | undefined>(() => {
    const { by, total } = options();
    const wanted = total === undefined ? state.grouping.value?.totals[0] : totalOf(total);
    return wanted && { by: [by], totals: [wanted] };
  });

  function totalOf(total: string | GroupingTotal): GroupingTotal {
    if (typeof total !== "string") return total;
    const { defaults, all } = grouped.offered.value;
    const isIts = ({ field }: GroupingTotal) => field === total;
    return defaults.find(isIts) ?? all.find(isIts) ?? { fn: "sum", field: total };
  }

  const asked = computed<AskedChart | null>(() => {
    if (!state.grouping.value || !input.value) return null;
    const own = grouped.resolve(input.value);
    const [by] = own.by;
    const [total] = own.totals;
    if (!by || !total) return null;
    const column = columnOf(total.field);
    const { type } = typeOf(options().type, by, total);
    const isRound = isRing(type);
    const limit = pageSizeOf(options().limit ?? (isRound ? DEFAULT_SLICES : DEFAULT_LIMIT));
    const out = {
      by,
      total,
      limit: isRound ? Math.min(limit, MAX_SLICES) : limit,
      // Only where it matters: else a ring and bars with the same limit have the same points.
      max: isRound && limit >= MAX_SLICES ? MAX_SLICES : undefined,
      refFields: column ? measureRefs(column) : [],
    };
    const ref = out.refFields.length > 0 ? askedRef.value : undefined;
    const key = JSON.stringify([out, ref]);
    return { ...out, type, hasPeriods: by.period !== undefined, key };
  });

  const told = new Set<string>();
  /** Tells a developer, once, that the chart is not as asked for. */
  function explain(): void {
    const what = asked.value;
    if (!DEV || !what) return;
    const { type, limit = 0 } = options();
    const { type: drawn, why } = typeOf(type, what.by, what.total);
    const messages = [
      why && `A chart ${why}. It is drawn as ${drawn}.`,
      isRing(drawn) &&
        limit > MAX_SLICES &&
        `A ${drawn} shows ${MAX_SLICES} values at most, not ${limit}: the others are in "Others".`,
    ];
    for (const message of messages) {
      if (!message || told.has(message)) continue;
      told.add(message);
      console.warn(`[atscript-ui] ${message}`);
    }
  }

  // ── The filter of its field ─────────────────────────────────

  const own = computed<OwnFilter>(() => {
    const what = asked.value;
    const column = what && columnOf(what.by.field);
    if (!column) return { isChoice: false, limits: NO_CONDITIONS };
    const { field, period } = what.by;
    const { conditions, click } = filterOn(state, field);
    if (conditions.length === 0) return { isChoice: false, limits: NO_CONDITIONS };

    const limits = click?.before ?? NO_CONDITIONS;
    if (!period) {
      const values = chosenValues(column, conditions);
      return values ? { isChoice: true, limits, values } : { isChoice: false, limits: conditions };
    }
    const clock = grouped.clock.value;
    const isOwn = () => {
      const scope = selectionSignature(grouped.scope(field, limits));
      const key = periodKey(scope, clockKeyOf(clock), what.by, currentRef.value);
      return isOnePeriod(column, conditions, periods.value.get(key) ?? period, clock);
    };
    if (click?.period !== period && !isOwn()) return { isChoice: false, limits: conditions };
    const times = rangesOfConditions(column, conditions, clock);
    return { isChoice: true, limits, times };
  });

  // ── Loading ─────────────────────────────────────────────────

  const loader = createLoader<AskedChart, ChartPage>(state, {
    asked: () => asked.value,
    async load(what, round, ask) {
      const source = state.tableDef.value!;
      const { by, total, limit, max, refFields } = what;
      // At the start with a choice, by a link: in another currency the chosen point may be missing.
      const isStart = own.value.isChoice && askedRef.value === undefined && firstRef === undefined;
      const [refs, ofChosen] = await Promise.all([
        refsOf(what, round, ask),
        isStart ? refsOf(what, roundOf(grouped.scope(), round.epoch), ask) : [],
      ]);
      const ref = pickRef(refs, ofChosen[0]?.value);
      const page = { what, refs, ref, groups: [], more: false, now: Date.now() };
      currentRef.value = ref?.value;
      if (refFields.length > 0 && !ref) return page;

      const { clock } = round;
      const fixed = refFields
        .filter((field) => !onlyValueOf(source, field, round.scope.filter))
        .map((field) => ({ field, value: ref!.refs[field] }));
      const filter = mergeFilters(round.scope.filter, groupFilter(fixed));
      const scope = { ...round.scope, filter };
      const common = { scope, totals: [total], clock, settled: refFields };
      if (!by.period) {
        const sort = { total, direction: "desc" as const };
        const input = { ...common, by, sort, limit, max };
        return { ...page, ...(await loadTopGroups(source, input, ask)) };
      }
      const key = periodKey(round.scopeKey, round.clockKey, by, ref?.value);
      const from = { ...by, period: periods.value.get(key) ?? by.period };
      const found = await loadPeriods(
        source,
        { ...common, by: from, max: MAX_PERIODS },
        ask,
        // Told before the points come: by a longer period the filter may be no choice any more.
        (period) => {
          const kept = periods.value.size < MAX_KEPT ? periods.value : new Map();
          periods.value = withEntry(kept, key, period);
        },
      );
      return { ...page, ...found };
    },
    onLoaded(page, { by, key }) {
      firstRef ??= page.ref?.value;
      texts.load(by, page.groups);
      most.value = { key, count: pointCount.value };
    },
  });
  const { page, loading, outdated, error } = loader;

  async function refsOf(
    { refFields }: AskedChart,
    round: Pick<Round, "scope" | "signature">,
    ask: Parameters<typeof loadRefs>[3],
  ): Promise<RefChoice[]> {
    if (refFields.length === 0) return [];
    const source = state.tableDef.value!;
    const only = refFields.map((field) => onlyValueOf(source, field, round.scope.filter));
    let list = only.every((one) => one !== undefined)
      ? [Object.fromEntries(refFields.map((field, i) => [field, only[i]!.value]))]
      : share.refs.get(round, refFields);
    if (!list) {
      list = await loadRefs(source, round.scope, refFields, ask);
      share.refs.set(round, refFields, list);
    }
    return list.map((refs) => {
      const values = refFields.map((field) => refs[field] ?? null);
      const [first] = values;
      const isPlain = values.length === 1 && first !== null && first !== "";
      return {
        refs,
        value: isPlain ? str(first) : JSON.stringify(values),
        text: values.map((value) => str(value ?? "") || texts.t("UI_FILTER_EMPTY")).join(" / "),
      };
    });
  }

  /**
   * The one of the user or the first one shown (`start`: the one to begin with), then the last one
   * shown, then that of most rows.
   */
  function pickRef(refs: readonly RefChoice[], start?: string): RefChoice | undefined {
    for (const wanted of [askedRef.value ?? firstRef ?? start, page.value?.ref?.value]) {
      const found = refs.find((one) => one.value === wanted);
      if (found) return found;
    }
    return refs[0];
  }

  const loads = createLoads(
    state,
    {
      ...loader,
      run(round) {
        if (round && input.value) grouped.report(input.value);
        if (round) explain();
        loader.run(round);
      },
    },
    {
      scope: () => grouped.scope(asked.value?.by.field, asked.value ? own.value.limits : undefined),
      // Also a wrong name in place of another one, to be told of.
      also: () => asked.value?.key ?? JSON.stringify(input.value ?? null),
    },
  );

  // ── What it shows ───────────────────────────────────────────

  /** What the points are of. Another way to draw the same ones needs no request. */
  const shown = computed(() => {
    const what = page.value?.what;
    return what && asked.value?.key === what.key ? asked.value : what;
  });

  const measure = computed(() => {
    const what = page.value?.what;
    const { locale } = state.textOptions.value;
    return (
      what && totalMeasure(what.total, columnOf(what.total.field), page.value!.ref?.refs, locale)
    );
  });

  type Drawn = Omit<ChartPoint, "isChosen" | "canChoose" | "start" | "share" | "part" | "partText">;

  const drawn = computed<Drawn[]>(() => {
    const now = page.value;
    if (!now) return [];
    const { by, total } = now.what;
    const options = state.textOptions.value;
    const column = columnOf(total.field);
    const pointOf = (value: unknown, entry: TotalEntry | undefined) => {
      const step = { field: by.field, period: now.period, value };
      const hasValue = (entry?.value ?? null) !== null;
      return {
        key: groupKey([step]),
        value,
        text: texts.group(step),
        label: hasValue ? totalText(total, column, entry!, options) : texts.t("UI_CHART_NO_VALUE"),
        size: hasValue ? chartNumber(entry!.value, measure.value) : null,
        isRest: false,
        isEmptyGroup: value === null || value === "",
        entry: hasValue ? entry : undefined,
      };
    };
    const entryOf = (group: TotalsGroup) => group.totals[totalKey(total)]![0];

    if (now.labels) {
      const groups = new Map(now.groups.map((group) => [group.path[0]!.value, group]));
      const labels: unknown[] = groups.has(null) ? [...now.labels, null] : [...now.labels];
      // Of no rows the sum is 0, but the average, the least and the greatest are nothing.
      const none = ["sum", "count", "countDistinct"].includes(total.fn)
        ? { value: 0, ...(now.ref && { refs: now.ref.refs }) }
        : undefined;
      return labels.map((label) => {
        const group = groups.get(label);
        return pointOf(label, group ? entryOf(group) : none);
      });
    }
    const points: Drawn[] = now.groups.map((group) =>
      pointOf(group.path[0]!.value, entryOf(group)),
    );
    if (now.rest) {
      points.push({
        ...pointOf(undefined, entryOf(now.rest)),
        key: "rest",
        text: texts.t("UI_CHART_OTHERS"),
        isRest: true,
      });
    }
    return points;
  });

  const pointCount = computed(() => {
    const { key, count } = most.value;
    // Without points after an error those of before count: they come back.
    const what = page.value?.what ?? asked.value;
    return Math.max(drawn.value.length, what?.key === key ? count : 0);
  });

  const whole = computed<ChartWhole | undefined>(() => {
    const now = page.value;
    if (!now || !measure.value || now.more || !addsUp(now.what.total)) return undefined;
    const known = drawn.value.filter((point) => point.size !== null);
    if (known.some((point) => point.size! < 0)) return undefined;
    const all = sumOfValues(known.map((point) => point.entry!.value as number | string));
    const value = chartNumber(all, measure.value);
    if (!value) return undefined;
    const { total } = now.what;
    const entry = { value: all, refs: now.ref?.refs };
    const label = totalText(total, columnOf(total.field), entry, state.textOptions.value);
    return { value, label };
  });

  const type = computed<ChartType>(() => {
    const what = shown.value ?? asked.value;
    if (!what) return "bars";
    // The numbers of the moment, not a mistake: nobody is told.
    if (page.value && isRing(what.type) && !whole.value) return "bars";
    return what.type === "line" && page.value?.hasGaps ? "columns" : what.type;
  });
  const isInTime = () => type.value === "columns" || type.value === "line";

  const scale = computed(() =>
    chartScale(
      drawn.value.map((point) => point.size),
      { isExact: !isInTime(), isWhole: measure.value?.isWhole },
    ),
  );

  /** The filter that a click on a point sets, and the times of a period in it. */
  interface Target {
    conditions?: FilterCondition[];
    times?: TimeRanges;
  }

  /** Apart, so that a click does not make all targets anew. */
  const limits = computed(() => own.value.limits);
  const targets = computed(() => {
    const out = new Map<string, Target>();
    const now = page.value;
    const column = now && columnOf(now.what.by.field);
    if (!column) return out;
    const { period } = now;
    const clock = grouped.clock.value;
    const within = period
      ? limits.value.length > 0
        ? rangesOfConditions(column, limits.value, clock)
        : ALL_TIME
      : undefined;
    for (const { key, value, isRest } of drawn.value) {
      if (isRest) continue;
      if (!period) out.set(key, { conditions: valueConditions(column, value) });
      // "Is empty" would leave out the timestamps before and after the years with periods.
      else if (within && value !== null) {
        const times = commonRanges([periodRange(value as string, period, clock)], within);
        out.set(key, { times, conditions: rangeConditions(column, times, clock) });
      }
    }
    return out;
  });

  const points = computed<ChartPoint[]>(() => {
    const { isChoice, values, times } = own.value;
    const column = page.value && columnOf(page.value.what.by.field);
    const isChosen = ({ key, value, isRest }: Drawn): boolean => {
      if (!isChoice || isRest || !column) return false;
      if (values) return values.some((one) => isSameValue(column, one, value));
      const target = targets.value.get(key);
      return !!times && !!target?.times && hasRanges(times, target.times);
    };
    const all = whole.value?.value;
    const { locale } = state.textOptions.value;
    const partOf = (size: number | null) => {
      const part = all === undefined || size === null ? null : (size / all) * 100;
      return { part, partText: part === null ? "" : partText(part, locale) };
    };
    return drawn.value.map((point) => ({
      ...point,
      ...scale.value.barOf(point.size),
      ...partOf(point.size),
      isChosen: isChosen(point),
      canChoose: targets.value.get(point.key)?.conditions !== undefined,
    }));
  });

  const trend = computed<ChartTrend | undefined>(() => {
    const now = page.value;
    const { period } = now ?? {};
    if (!options().trend || !now || !period || now.hasGaps || !isInTime()) return undefined;
    // It is not over: what it has so far would always pull the line down.
    const clock = grouped.clock.value;
    const present = bucketLabel(now.now, period, periodZone(clock), periodWeekStart(clock));
    const bars = drawn.value.map((point) => ({ ...point, ...scale.value.barOf(point.size) }));
    const line = chartTrend(bars, (point) => point.value === present);
    if (!line) return undefined;
    const { total } = now.what;
    const value = line.perStep * 10 ** (measure.value?.minorDigits ?? 0);
    const entry = { value, refs: now.ref?.refs };
    const change = changeText(total, columnOf(total.field), entry, state.textOptions.value);
    return { ...line, label: texts.t(PERIOD_TEXTS[period].trend, { change }) };
  });

  // ── Choosing ────────────────────────────────────────────────

  /** Writes the filter of the field, and nothing else. A click is no typing: nobody waits for more. */
  function write(field: string, conditions: readonly FilterCondition[], choice?: Choice): void {
    chosen.value = withEntry(chosen.value, field, choice);
    state.setFieldFilter(field, [...conditions]);
    grouped.settle();
  }

  function clear(): void {
    const { isChoice, limits } = own.value;
    if (isChoice) write(asked.value!.by.field, limits);
  }

  function choose({ key }: Pick<ChartPoint, "key">): void {
    const conditions = targets.value.get(key)?.conditions;
    const what = asked.value;
    if (!conditions || !what || page.value?.what.by.field !== what.by.field) return;
    const now = points.value.filter((point) => point.isChosen);
    const isAlone = now.length === 1 && now[0]!.key === key;
    const { values, limits } = own.value;
    const { field, period } = what.by;
    if (isAlone && (values?.length ?? 1) === 1) clear();
    else write(field, conditions, { conditions, before: limits, period });
  }

  const refs = computed<ChartRef[]>(
    () => page.value?.refs.map(({ value, text }) => ({ value, text })) ?? [],
  );
  const label = computed(() => {
    const { label } = options();
    const what = page.value?.what ?? asked.value;
    if (label !== undefined || !what) return label ?? "";
    const { locale } = state.textOptions.value;
    /** As it reads in a sentence, and as it is. */
    const labels = (path: string) => {
      const label = texts.label(path);
      return { field: inSentence(label, path, locale), label };
    };
    const { fn, field } = what.total;
    const total =
      fn === "sum" || field === "*"
        ? texts.totals([what.total])[0]!.text
        : texts.t(TOTAL_TITLES[fn], labels(field));
    const period = page.value?.period ?? what.by.period;
    if (period) return texts.t(PERIOD_TEXTS[period].title, { total });
    return texts.t("UI_CHART_BY_FIELD", { total, ...labels(what.by.field) });
  });

  return {
    type,
    points,
    pointCount,
    trend,
    whole,
    ticks: computed(() => {
      const { locale } = state.textOptions.value;
      return scale.value.ticks.map((value) => ({
        value,
        text: tickText(value, measure.value!, locale),
        place: scale.value.placeOf(value),
      }));
    }),
    zero: computed(() => scale.value.zero),
    choose,
    clear,
    hasChoice: computed(() => own.value.isChoice),
    refs,
    ref: computed(() => {
      const isThere = refs.value.some(({ value }) => value === askedRef.value);
      return isThere ? askedRef.value : page.value?.ref?.value;
    }),
    setRef(value) {
      if (refs.value.some((one) => one.value === value)) askedRef.value = value;
    },
    refLabel: computed(() => (page.value?.what.refFields ?? []).map(texts.label).join(" / ")),
    title: label,
    period: computed(() => page.value?.period ?? asked.value?.by.period),
    more: computed(() => page.value?.more ?? false),
    loading,
    outdated,
    error,
    isEmpty: computed(
      () =>
        !!asked.value &&
        !grouped.isHeld.value &&
        !loading.value &&
        !error.value &&
        points.value.length === 0,
    ),
    hasNothing: computed(() => !!state.tableDef.value && !!state.grouping.value && !asked.value),
    refresh: loads.refresh,
    start: () =>
      startUnits([
        loads,
        {
          // A filter changed elsewhere: what was there before the click is of no use any more.
          start: () =>
            watch(
              () => state.filters.value,
              (filters) => {
                for (const [field, { conditions }] of chosen.value) {
                  if (sameConditions(filters[field] ?? NO_CONDITIONS, conditions)) continue;
                  chosen.value = withEntry(chosen.value, field, undefined);
                }
              },
              { immediate: true, flush: "sync" },
            ),
        },
      ]),
  };
}

const PERIOD_TEXTS: Record<PeriodUnit, { title: string; trend: string }> = {
  hour: { title: "UI_CHART_BY_HOUR", trend: "UI_CHART_TREND_HOUR" },
  day: { title: "UI_CHART_BY_DAY", trend: "UI_CHART_TREND_DAY" },
  week: { title: "UI_CHART_BY_WEEK", trend: "UI_CHART_TREND_WEEK" },
  month: { title: "UI_CHART_BY_MONTH", trend: "UI_CHART_TREND_MONTH" },
  quarter: { title: "UI_CHART_BY_QUARTER", trend: "UI_CHART_TREND_QUARTER" },
  year: { title: "UI_CHART_BY_YEAR", trend: "UI_CHART_TREND_YEAR" },
};
const TOTAL_TITLES: Record<Exclude<TotalFn, "sum">, string> = {
  avg: "UI_CHART_TOTAL_AVG",
  min: "UI_CHART_TOTAL_MIN",
  max: "UI_CHART_TOTAL_MAX",
  count: "UI_CHART_TOTAL_COUNT",
  countDistinct: "UI_CHART_TOTAL_COUNT_DISTINCT",
};

const isRing = (type: ChartType | undefined): boolean => type === "donut" || type === "pie";
/** An average, a least value or a number of different ones is no part of that of all rows. */
const addsUp = ({ fn }: GroupingTotal): boolean => fn === "sum" || fn === "count";

/** How a chart can be drawn by its field and its total, and why not as asked for. */
function typeOf(
  wish: ChartType | undefined,
  by: GroupingField,
  total: GroupingTotal,
): { type: ChartType; why?: string } {
  const type = by.period ? "columns" : "bars";
  if (!wish) return { type };
  if (wish === "line" && !by.period) {
    return { type, why: `by "${by.field}" is no line: nothing is between two of its values` };
  }
  if (isRing(wish) && by.period) {
    return { type, why: `by "${by.field}" is no ${wish}: periods are no parts of a whole` };
  }
  if (isRing(wish) && !addsUp(total)) {
    const why = `of ${totalKey(total)} is no ${wish}: only a sum or a number of rows has parts`;
    return { type, why };
  }
  return { type: wish };
}

/**
 * A label in the middle of an English sentence: `Sold at` is `sold at`. The name of the field has to
 * show that its first word is no name and no abbreviation; `VAT code`, `iPhone model` and labels in
 * another language stay as they are.
 */
export function inSentence(label: string, path: string, locale?: string): string {
  const [first = ""] = label.split(" ");
  const words = path
    .replace(/([\p{Ll}\d])(\p{Lu})/gu, "$1 $2")
    .toLowerCase()
    .split(/[^\p{L}\d]+/u);
  const isPlain = /^\p{Lu}\p{Ll}+$/u.test(first) && words.includes(first.toLowerCase());
  const isEnglish = locale === undefined || /^en\b/i.test(locale);
  return isPlain && isEnglish ? label[0]!.toLowerCase() + label.slice(1) : label;
}
