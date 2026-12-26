import { mergeFilters, str, type ColumnDef, type PeriodUnit } from "@atscript/ui";
import {
  ALL_TIME,
  chartNumber,
  chartScale,
  chosenValues,
  commonRanges,
  groupFilter,
  groupKey,
  hasRanges,
  isFilled,
  isOnePeriod,
  isSameValue,
  loadPeriods,
  loadRefs,
  loadTopGroups,
  measureRefs,
  onlyValueOf,
  periodRange,
  rangeConditions,
  rangesOfConditions,
  sameConditions,
  selectionSignature,
  tickText,
  totalKey,
  totalMeasure,
  totalText,
  valueConditions,
  type FilterCondition,
  type GroupingField,
  type GroupingTotal,
  type TableGroupingInput,
  type TimeRanges,
  type TotalEntry,
  type TotalsGroup,
} from "@atscript/ui-table";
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
import { createLoader, createLoads, type Asked } from "./loader";
import { requestShareOf } from "./request-share";
import { clockKeyOf, pageSizeOf, type Round } from "./rounds";
import { createGroupingTexts } from "./texts";

export type ChartType = "bars" | "columns";

export interface TableChartOptions {
  /** One point per value of this field; a timestamp alone takes the period of its column. */
  by: string | GroupingField;
  /** What the points show: a field alone takes its own total. Default: the first of the grouping. */
  total?: string | GroupingTotal;
  /**
   * How it is drawn: columns for a period, else bars. The field alone decides which points there are:
   * periods in the order of time, values with the largest first.
   */
  type?: ChartType;
  /** How many values before "Others": 10 by default. A chart by a period shows 60 periods at most. */
  limit?: number;
  /** In place of the title. */
  label?: string;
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

/** A currency or a unit, or both, that the chart can show. */
export interface ChartRef {
  value: string;
  text: string;
}

/** All of a chart but its elements. */
export interface TableChart extends Unit {
  type: ComputedRef<ChartType>;
  points: ComputedRef<ChartPoint[]>;
  /** Round numbers, zero among them. Bars have none: their axis ends at the longest bar. */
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
  /** It has loaded, and there is nothing to show. */
  isEmpty: ComputedRef<boolean>;
  refresh: () => void;
}

const DEFAULT_LIMIT = 10;
const MAX_PERIODS = 60;
/** Periods found for other filters. */
const MAX_KEPT = 50;
const NO_CONDITIONS: readonly FilterCondition[] = [];

interface AskedChart extends Asked {
  by: GroupingField;
  total: GroupingTotal;
  type: ChartType;
  limit: number;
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
  more: boolean;
  refs: RefChoice[];
  ref?: RefChoice;
}

/** What a click in a chart has written into the filter of a field. */
interface Choice {
  conditions: readonly FilterCondition[];
  /** The filter of before: it goes on limiting the charts, and comes back. */
  before: readonly FilterCondition[];
  /** The period asked for in the chart of the click. */
  period: PeriodUnit | undefined;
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

type Choices = ShallowRef<ReadonlyMap<string, Choice>>;
const choices = new WeakMap<ReactiveTableState, Choices>();

/** By field, one for all charts of a table. */
function choicesOf(state: ReactiveTableState): Choices {
  let own = choices.get(state);
  if (!own) choices.set(state, (own = shallowRef(new Map())));
  return own;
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
    const { type, limit = DEFAULT_LIMIT } = options();
    const own = grouped.resolve(input.value);
    const [by] = own.by;
    const [total] = own.totals;
    if (!by || !total) return null;
    const column = columnOf(total.field);
    const out = {
      by,
      total,
      type: type ?? (by.period ? "columns" : "bars"),
      limit: pageSizeOf(limit),
      refFields: column ? measureRefs(column) : [],
    };
    const ref = out.refFields.length > 0 ? askedRef.value : undefined;
    return { ...out, hasPeriods: by.period !== undefined, key: JSON.stringify([out, ref]) };
  });

  // ── The filter of its field ─────────────────────────────────

  const own = computed<OwnFilter>(() => {
    const what = asked.value;
    const column = what && columnOf(what.by.field);
    if (!column) return { isChoice: false, limits: NO_CONDITIONS };
    const { field, period } = what.by;
    const conditions = state.filters.value[field]?.filter(isFilled) ?? NO_CONDITIONS;
    if (conditions.length === 0) return { isChoice: false, limits: NO_CONDITIONS };

    const known = chosen.value.get(field);
    const click = known && sameConditions(known.conditions, conditions) ? known : undefined;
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
      const { by, total, limit, refFields } = what;
      const refs = await refsOf(what, round, ask);
      const ref = pickRef(refs);
      const page = { what, refs, ref, groups: [], more: false };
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
        return { ...page, ...(await loadTopGroups(source, { ...common, by, sort, limit }, ask)) };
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
    onLoaded(page, { by }) {
      firstRef ??= page.ref?.value;
      texts.load(by, page.groups);
    },
  });
  const { page, loading, outdated, error } = loader;

  async function refsOf(
    { refFields }: AskedChart,
    round: Round,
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

  /** The one of the user or the first one shown, then the last one shown, then that of most rows. */
  function pickRef(refs: readonly RefChoice[]): RefChoice | undefined {
    for (const wanted of [askedRef.value ?? firstRef, page.value?.ref?.value]) {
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
        loader.run(round);
      },
    },
    {
      scope: () => grouped.scope(asked.value?.by.field, asked.value ? own.value.limits : undefined),
      also: () => asked.value?.key ?? "",
    },
  );

  // ── What it shows ───────────────────────────────────────────

  const measure = computed(() => {
    const what = page.value?.what;
    const { locale } = state.textOptions.value;
    return (
      what && totalMeasure(what.total, columnOf(what.total.field), page.value!.ref?.refs, locale)
    );
  });

  type Drawn = Omit<ChartPoint, "isChosen" | "canChoose" | "start" | "share">;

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

  const scale = computed(() =>
    chartScale(
      drawn.value.map((point) => point.size),
      { isExact: page.value?.what.type === "bars", isWhole: measure.value?.isWhole },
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
    return drawn.value.map((point) => ({
      ...point,
      ...scale.value.barOf(point.size),
      isChosen: isChosen(point),
      canChoose: targets.value.get(point.key)?.conditions !== undefined,
    }));
  });

  // ── Choosing ────────────────────────────────────────────────

  /** Writes the filter of the field, and nothing else. A click is no typing: nobody waits for more. */
  function write(field: string, conditions: readonly FilterCondition[], choice?: Choice): void {
    chosen.value = withEntry(chosen.value, field, choice);
    state.setFieldFilter(field, [...conditions]);
    grouped.settleFilters();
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
    const total = texts.totals([what.total])[0]!.text;
    const period = page.value?.period ?? what.by.period;
    if (period) return texts.t(PERIOD_TITLES[period], { total });
    const field = texts.label(what.by.field);
    const { locale } = state.textOptions.value;
    return texts.t("UI_CHART_BY_FIELD", {
      total,
      field: inSentence(field, what.by.field, locale),
      label: field,
    });
  });

  return {
    type: computed(() => page.value?.what.type ?? asked.value?.type ?? "bars"),
    points,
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
        !!state.grouping.value &&
        !grouped.isHeld.value &&
        !loading.value &&
        !error.value &&
        points.value.length === 0,
    ),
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

const PERIOD_TITLES: Record<PeriodUnit, string> = {
  hour: "UI_CHART_BY_HOUR",
  day: "UI_CHART_BY_DAY",
  week: "UI_CHART_BY_WEEK",
  month: "UI_CHART_BY_MONTH",
  quarter: "UI_CHART_BY_QUARTER",
  year: "UI_CHART_BY_YEAR",
};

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
