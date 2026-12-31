import { mergeFilters, type ColumnDef, type PeriodUnit } from "@atscript/ui";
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
  loadLastGroups,
  loadPeriods,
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
  textPeriods,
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
  nextTick,
  shallowRef,
  watch,
  type ComputedRef,
  type Unit,
} from "../../reactivity";
import { startUnits } from "../../units";
import type { ReactiveTableState } from "../types";
import {
  createChartChoices,
  textPeriodOf,
  type ChartByChoice,
  type ChartTotalChoice,
  type ChartChoicesPart,
} from "./chart-choices";
import { choicesOf, filterOn, NO_CONDITIONS, type Choice } from "./choices";
import { createLoader, createLoads, orUnknown, type Asked } from "./loader";
import {
  loadRefChoices,
  pickRef,
  tableRefOf,
  type Ask,
  type ChartRef,
  type RefChoice,
  type TableRef,
} from "./refs";
import { clockKeyOf, pageSizeOf, roundOf, type Round } from "./rounds";
import { createSearchNote, type BusyNotePart, type SearchNotePart } from "./search-note";
import { createGroupingTexts, totalOf } from "./texts";

export type { ChartRef } from "./refs";

export type ChartType = "bars" | "columns" | "line" | "donut" | "pie";

export interface TableChartOptions {
  /**
   * One point per value of this field; a timestamp alone takes the period of its column. A `period`
   * for a text or a whole number says what it is: `2026-11` is a month. Needed without `byChoices`.
   */
  by?: string | GroupingField | undefined;
  /**
   * The fields the user can choose from, in the order of the menu: `<AsChart>` has it at its title.
   * It starts with the first one, or with `by`. `type`, `sort`, `limit` and `trend` count for each
   * field they fit, and a choice can have its own: `{ by: "stars", sort: "group" }`.
   */
  byChoices?: readonly ChartByChoice[] | undefined;
  /** What the points show: a field alone takes its own total. Default: the first of the grouping. */
  total?: string | GroupingTotal | undefined;
  /**
   * The totals the user can choose from. It starts with the first one, or with `total`. A choice can
   * have a name for the menu and the title: `{ total: "total", label: "Revenue" }`.
   */
  totalChoices?: readonly ChartTotalChoice[] | undefined;
  /**
   * The chart shows another field: the user has chosen it. With this and `by` the page holds the
   * choice, and has to give it back as `by`; without `by` the chart holds it itself.
   */
  onByChange?: ((by: string | GroupingField) => void) | undefined;
  /** The same for `total`. */
  onTotalChange?: ((total: string | GroupingTotal) => void) | undefined;
  /**
   * The order of values: by their total with the largest first (the default), or `"group"`, by the
   * values themselves. Periods are always in the order of time.
   */
  sort?: "total" | "group" | undefined;
  /**
   * How it is drawn: columns for a period, else bars. The field alone decides which points there are:
   * periods in the order of time, values as `sort` says. A line needs a period; a donut and a
   * pie need values, and a total whose parts add up. Else it is drawn as one of the first two.
   */
  type?: ChartType | undefined;
  /** With periods as columns or as a line: the straight line nearest to them. */
  trend?: boolean | undefined;
  /**
   * How many values before "Others": 10 by default, in a donut and a pie 5, and there 8 at most.
   * With `sort: "group"` the last ones, without "Others". A chart by a period shows 60 periods at
   * most, by the period of a text the last `limit` of them.
   */
  limit?: number | undefined;
  /**
   * Keeps what the user has chosen in the address and in saved views: `$chart.main=country`. One
   * name for each chart of a table.
   */
  name?: string | undefined;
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
  /** Where the others are the periods of a text: a value that is none, such as `open`. */
  isNoPeriod?: boolean;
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

/** All of a chart but its elements. */
export interface TableChart extends Unit, SearchNotePart, BusyNotePart, ChartChoicesPart {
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
  /**
   * The currencies or units there are, those of the most rows first; empty for a plain number, and
   * with `AsKpis` on the page: their switch is for the charts, too.
   */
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
  /** There are older periods than the first one here, or with `sort: "group"` groups before it. */
  more: ComputedRef<boolean>;
  /** The same in words, to stand beside the title: "only the last 12". */
  moreText: ComputedRef<string | undefined>;
  /** Also before the first numbers. Not during a silent refresh. */
  loading: ComputedRef<boolean>;
  /** The points there are will be replaced: newer ones are on their way. */
  outdated: ComputedRef<boolean>;
  /** Why there are no points; `refresh` asks again. */
  error: ComputedRef<Error | null>;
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
  /** What the values of a field without periods are, as the page says. */
  textPeriod?: PeriodUnit;
  /** So many of them. */
  periodLimit?: number;
  /** By the groups themselves: the last ones, and no rest. */
  isByGroup?: boolean;
  total: GroupingTotal;
  /** Without what only the numbers can rule out. */
  type: ChartType;
  /** The same for values that turn out to be no periods. */
  valuesType: ChartType;
  limit: number;
  /** So many points at most, beside "Others". */
  max?: number;
  /** The fields with the currency and the unit of the total. */
  refFields: string[];
  /** That of the tiles, which this chart follows when there are any. */
  choice?: TableRef;
}

interface ChartRefs {
  refs: RefChoice[];
  ref?: RefChoice;
}

interface ChartPage extends ChartRefs {
  what: AskedChart;
  groups: readonly TotalsGroup[];
  rest?: TotalsGroup;
  period?: PeriodUnit;
  /** With a period: all from the first to the last one. */
  labels?: readonly string[];
  /** With the periods of a text: what the field holds, by label. */
  values?: ReadonlyMap<unknown, unknown>;
  hasGaps?: boolean;
  /** When it was loaded. */
  now: number;
  more: boolean;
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

/** Names the fields with the currency and the unit. */
const refsOf = ({ refFields }: Pick<AskedChart, "refFields">) => JSON.stringify(refFields);

const unitOf = ({ by, textPeriod }: Pick<AskedChart, "by" | "textPeriod">) =>
  by.period ?? textPeriod;

const periodKey = (
  scope: string,
  clock: string,
  { field, period }: GroupingField,
  ref: string | undefined,
) => JSON.stringify([scope, clock, field, period, ref]);

/** The chart of one total by one field: its points as finished texts and places, and the filter a click sets. */
export function createTableChart(
  state: ReactiveTableState,
  given: () => TableChartOptions,
): TableChart {
  const { grouped } = state;
  const texts = createGroupingTexts(state);
  const chosen = choicesOf(state);
  const choices = createChartChoices(state, texts, given);
  const options = () => choices.options.value;
  if (DEV && !given().by && !given().byChoices?.length) {
    console.warn(
      "[atscript-ui] A chart needs `by`, the field with a point per value, or `byChoices`.",
    );
  }
  /** The currency the user has switched to in this chart, or the unit: by the fields that hold it. */
  const askedRefs = shallowRef<ReadonlyMap<string, string>>(new Map());
  /** The first one shown: without a switch of the user the chart comes back to it. */
  const firstRefs = new Map<string, string>();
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
    const wanted = total === undefined ? state.grouping.value?.totals[0] : totalOf(state, total);
    return by && wanted ? { by: [by], totals: [wanted] } : undefined;
  });

  const asked = computed<AskedChart | null>(() => {
    if (!state.grouping.value || !input.value) return null;
    const own = grouped.resolve(input.value);
    const [by] = own.by;
    const [total] = own.totals;
    if (!by || !total) return null;
    const column = columnOf(total.field);
    const textPeriod = by.period ? undefined : textPeriodOf(options().by, columnOf(by.field));
    const { type } = typeOf(options().type, { by, textPeriod }, total);
    const { type: valuesType } = typeOf(options().type, { by }, total);
    const isRound = isRing(valuesType);
    const wanted = options().limit;
    const limit = pageSizeOf(wanted ?? (isRound ? DEFAULT_SLICES : DEFAULT_LIMIT));
    const refFields = column ? measureRefs(column) : [];
    const choice = refFields.length > 0 ? tableRefOf(state, refFields) : undefined;
    const out = {
      by,
      ...(textPeriod && {
        textPeriod,
        periodLimit: Math.min(pageSizeOf(wanted ?? MAX_PERIODS), MAX_PERIODS),
      }),
      ...(options().sort === "group" && !isRound && !by.period && { isByGroup: true }),
      total,
      limit: isRound ? Math.min(limit, MAX_SLICES) : limit,
      // Only where it matters: else a ring and bars with the same limit have the same points.
      max: isRound && limit >= MAX_SLICES ? MAX_SLICES : undefined,
      refFields,
    };
    const isFollowing = choice !== undefined && isFollower(choice);
    const ref = isFollowing ? choice.coming()?.value : choice && askedRefs.value.get(refsOf(out));
    // Without the tiles it needs the list of currencies for its own switch.
    const key = JSON.stringify([out, ref, isFollowing]);
    return { ...out, choice, type, valuesType, hasPeriods: by.period !== undefined, key };
  });

  const told = new Set<string>();
  function tell(message: string): void {
    if (!DEV || told.has(message)) return;
    told.add(message);
    console.warn(`[atscript-ui] ${message}`);
  }
  /** Tells a developer, once, that the chart is not as asked for. */
  function explain(): void {
    const what = asked.value;
    if (!DEV || !what) return;
    const { isOfApp } = choices;
    const { type, limit = 0, trend, sort, by } = options();
    const { type: drawn, why } = typeOf(type, what, what.total);
    const unit = typeof by === "object" ? by.period : undefined;
    const messages = [
      unit &&
        !unitOf(what) &&
        `The values of "${what.by.field}" are no periods by ${unit}: the chart shows them as they are. ` +
          "A text or a whole number can be a day, a month, a quarter or a year.",
      sort === "group" &&
        isOfApp("sort") &&
        isRing(drawn) &&
        `A ${drawn} has the largest value first: \`sort="group"\` is for bars and columns.`,
      sort === "total" &&
        isOfApp("sort") &&
        unitOf(what) &&
        `A chart by "${what.by.field}" has its periods in the order of time, not by their total.`,
      why &&
        isOfApp("type") &&
        // The user has chosen the total.
        !(choices.hasTotals() && !addsUp(what.total)) &&
        `A chart ${why}. It is drawn as ${drawn}.`,
      trend &&
        isOfApp("trend") &&
        (unitOf(what)
          ? drawn === "bars" && "A chart drawn as bars has no trend: take columns or a line."
          : `A chart by "${what.by.field}" has no trend: only periods have one.`),
      isRing(drawn) &&
        isOfApp("limit") &&
        limit > MAX_SLICES &&
        `A ${drawn} shows ${MAX_SLICES} values at most, not ${limit}: the others are in "Others".`,
    ];
    for (const message of messages) if (message) tell(message);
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
      const { by, total, limit, max, refFields, choice } = what;
      const { refs, ref } =
        choice && isFollower(choice)
          ? await followedRef(choice, round, ask)
          : await ownRef(what, round, ask);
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
      const { textPeriod } = what;
      if (textPeriod) {
        const max = what.periodLimit!;
        const found = await loadLastGroups(source, { ...common, by, limit: max }, ask);
        const read = textPeriods(found.groups, textPeriod, max);
        if (read) {
          const { isCut, ...periods } = read;
          return { ...page, ...periods, period: textPeriod, more: found.more || isCut };
        }
        // Only rows without a value, or none: nothing says that the others are no periods.
        if (found.groups.every(({ path }) => hasNoValue(path[0]!))) {
          return { ...page, ...found, period: textPeriod, labels: [] };
        }
        tell(
          `No value of "${by.field}" is a ${textPeriod} in a form that the chart knows, such as ` +
            `${PERIOD_FORMS[textPeriod]}: it shows them as they are.`,
        );
      }
      if (what.isByGroup) {
        return { ...page, ...(await loadLastGroups(source, { ...common, by, limit }, ask)) };
      }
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
    onLoaded(page, what) {
      const { by, key } = what;
      const { ref } = page;
      if (ref && !firstRefs.has(refsOf(what))) firstRefs.set(refsOf(what), ref.value);
      if (!page.period) texts.load(by, page.groups);
      most.value = { key, count: pointCount.value };
    },
  });
  const { page, loading, outdated } = loader;
  const error = orUnknown(state, () => loader.error.value);

  /** The one of the tiles, which the chart has as well: it leaves out no row that they count. */
  async function followedRef(choice: TableRef, { epoch }: Round, ask: Ask): Promise<ChartRefs> {
    const found = await choice.find(epoch, ask);
    // If this has changed the currency, the chart asks again by itself, and this load is cancelled.
    await nextTick();
    return { refs: [], ref: pickRef(found, choice.asked.value) };
  }

  /**
   * The one of the user or the first one shown (at the start that of most of the chosen rows), then
   * the last one shown, then that of most rows.
   */
  async function ownRef(what: AskedChart, round: Round, ask: Ask): Promise<ChartRefs> {
    const { refFields } = what;
    const asked = askedRefs.value.get(refsOf(what));
    const firstRef = firstRefs.get(refsOf(what));
    // At the start with a choice, by a link: in another currency the chosen point may be missing.
    const isStart = own.value.isChoice && asked === undefined && firstRef === undefined;
    const [refs, ofChosen] = await Promise.all([
      loadRefChoices(state, refFields, round, ask),
      isStart ? loadRefChoices(state, refFields, roundOf(grouped.scope(), round.epoch), ask) : [],
    ]);
    for (const wanted of [asked ?? firstRef ?? ofChosen[0]?.value, page.value?.ref?.value]) {
      const ref = refs.find((one) => one.value === wanted);
      if (ref) return { refs, ref };
    }
    return { refs, ref: refs[0] };
  }

  const loads = createLoads(
    state,
    {
      ...loader,
      run(round) {
        if (round && input.value) grouped.report(input.value);
        if (round) choices.report();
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
    /** `isAsItIs`: the value is none of the periods. */
    const pointOf = (value: unknown, entry: TotalEntry | undefined, isAsItIs = false) => {
      const step = { field: by.field, period: isAsItIs ? undefined : now.period, value };
      const hasValue = (entry?.value ?? null) !== null;
      return {
        key: groupKey([step]),
        value,
        text: texts.group(step),
        label: hasValue ? totalText(total, column, entry!, options) : texts.t("UI_CHART_NO_VALUE"),
        size: hasValue ? chartNumber(entry!.value, measure.value) : null,
        isRest: false,
        isEmptyGroup: hasNoValue({ value }),
        entry: hasValue ? entry : undefined,
      };
    };
    const entryOf = (group: TotalsGroup) => group.totals[totalKey(total)]![0];

    if (now.labels) {
      const groups = new Map(now.groups.map((group) => [group.path[0]!.value, group]));
      const known = new Set<unknown>(now.labels);
      const others = [...groups.keys()].filter((value) => !known.has(value));
      // Of no rows the sum is 0, but the average, the least and the greatest are nothing.
      const none = ["sum", "count", "countDistinct"].includes(total.fn)
        ? { value: 0, ...(now.ref && { refs: now.ref.refs }) }
        : undefined;
      return [
        ...now.labels.map((label) => {
          const group = groups.get(label);
          return pointOf(label, group ? entryOf(group) : none);
        }),
        ...others.map((value) => {
          const point = pointOf(value, entryOf(groups.get(value)!), true);
          return point.isEmptyGroup ? point : { ...point, isNoPeriod: true };
        }),
      ];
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
    const type = page.value && isUnread(page.value) ? what.valuesType : what.type;
    // The numbers of the moment, not a mistake: nobody is told.
    if (page.value && isRing(type) && !whole.value) return "bars";
    return type === "line" && page.value?.hasGaps ? "columns" : type;
  });
  /** The chart has another axis than one of bars. */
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

  /** What the field holds for the value of a point. */
  const heldBy = (value: unknown) => page.value?.values?.get(value) ?? value;

  /** Apart, so that a click does not make all targets anew. */
  const limits = computed(() => own.value.limits);
  const targets = computed(() => {
    const out = new Map<string, Target>();
    const now = page.value;
    const column = now && columnOf(now.what.by.field);
    if (!column) return out;
    const { period } = now.what.by.period ? now : {};
    const clock = grouped.clock.value;
    const within = period
      ? limits.value.length > 0
        ? rangesOfConditions(column, limits.value, clock)
        : ALL_TIME
      : undefined;
    for (const { key, value, isRest } of drawn.value) {
      if (isRest) continue;
      if (!period) out.set(key, { conditions: valueConditions(column, heldBy(value)) });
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
      if (values) return values.some((one) => isSameValue(column, one, heldBy(value)));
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

  const more = computed(() => page.value?.more ?? false);
  const refs = computed<ChartRef[]>(() => {
    const choice = asked.value?.choice;
    if (!page.value || (choice && isFollower(choice))) return [];
    return page.value.refs.map(({ value, text }) => ({ value, text }));
  });
  const currentPeriod = () => {
    const now = page.value;
    if (now && isUnread(now)) return undefined;
    const what = now?.what ?? asked.value;
    return now?.period ?? (what ? unitOf(what) : undefined);
  };
  const label = computed(() => {
    const { label } = options();
    const what = page.value?.what ?? asked.value;
    if (label !== undefined || !what) return label ?? "";
    const total = choices.phrase(what.total);
    const period = currentPeriod();
    if (period) return texts.t(PERIOD_TEXTS[period].title, { total });
    return texts.t("UI_CHART_BY_FIELD", { total, ...texts.labels(what.by.field) });
  });

  const hasNothing = computed(
    () => !!state.tableDef.value && !!state.grouping.value && !asked.value,
  );
  const { searchNote, clearSearch, offlineNote, busyNote, ...search } = createSearchNote(state, {
    place: "body",
    isShown: () => !hasNothing.value,
    age: () => loader.age.value,
    isAwaited: () => loading.value,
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
      const choice = asked.value?.choice;
      if (choice && isFollower(choice)) {
        return (page.value?.ref ?? choice.coming())?.value;
      }
      const what = page.value?.what;
      const wanted = what && askedRefs.value.get(refsOf(what));
      const isThere = refs.value.some(({ value }) => value === wanted);
      return isThere ? wanted : page.value?.ref?.value;
    }),
    setRef(value) {
      const choice = asked.value?.choice;
      if (choice && isFollower(choice)) {
        if (choice.has(value)) choice.asked.value = value;
      } else if (refs.value.some((one) => one.value === value)) {
        askedRefs.value = withEntry(askedRefs.value, refsOf(page.value!.what), value);
      }
    },
    refLabel: computed(() => (page.value?.what.refFields ?? []).map(texts.label).join(" / ")),
    title: label,
    period: computed(currentPeriod),
    more,
    moreText: computed(() => {
      if (!more.value) return undefined;
      const { labels, groups } = page.value!;
      const count = labels?.length ?? groups.filter(({ path }) => !hasNoValue(path[0]!)).length;
      return texts.t("UI_CHART_LAST", { count });
    }),
    loading,
    outdated,
    error,
    isEmpty: computed(
      () =>
        !!asked.value &&
        !grouped.isHeld.value &&
        !grouped.hasNoTotals.value &&
        !loading.value &&
        !error.value &&
        points.value.length === 0,
    ),
    hasNothing,
    searchNote,
    clearSearch,
    offlineNote,
    busyNote,
    byChoices: choices.byChoices,
    totalChoices: choices.totalChoices,
    setBy: choices.setBy,
    setTotal: choices.setTotal,
    refresh: loads.refresh,
    start: () =>
      startUnits([
        choices,
        search,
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

/** How a text says them, for a developer. */
const PERIOD_FORMS: Partial<Record<PeriodUnit, string>> = {
  day: "2026-11-30 or 20261130",
  month: "2026-11 or 202611",
  quarter: "2026-Q4 or 20264",
  year: "2026",
};

const hasNoValue = ({ value }: { value: unknown }): boolean => value === null || value === "";
/** The page calls the values periods, and none of them is one. */
const isUnread = ({ what, period, groups }: ChartPage): boolean =>
  what.textPeriod !== undefined && period === undefined && groups.length > 0;
/** The tiles of the page have the switch for its currency. */
const isFollower = ({ leaders }: TableRef): boolean => leaders.value > 0;
const isRing = (type: ChartType | undefined): boolean => type === "donut" || type === "pie";
/** An average, a least value or a number of different ones is no part of that of all rows. */
const addsUp = ({ fn }: GroupingTotal): boolean => fn === "sum" || fn === "count";

/** How a chart can be drawn by its field and its total, and why not as asked for. */
function typeOf(
  wish: ChartType | undefined,
  what: Pick<AskedChart, "by" | "textPeriod">,
  total: GroupingTotal,
): { type: ChartType; why?: string } {
  const { by } = what;
  const unit = unitOf(what);
  const type = unit ? "columns" : "bars";
  if (!wish) return { type };
  if (wish === "line" && !unit) {
    return { type, why: `by "${by.field}" is no line: nothing is between two of its values` };
  }
  if (isRing(wish) && unit) {
    return { type, why: `by "${by.field}" is no ${wish}: periods are no parts of a whole` };
  }
  if (isRing(wish) && !addsUp(total)) {
    const why = `of ${totalKey(total)} is no ${wish}: only a sum or a number of rows has parts`;
    return { type, why };
  }
  return { type: wish };
}
