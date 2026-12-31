import type { ColumnDef, PeriodUnit, UiT } from "@atscript/ui";
import {
  canBePeriods,
  DEV,
  levelKey,
  totalKey,
  type ChartPick,
  type GroupingField,
  type GroupingTotal,
} from "@atscript/ui-table";
import {
  computed,
  nextTick,
  shallowRef,
  watch,
  type ComputedRef,
  type Ref,
  type Unit,
} from "../../reactivity";
import { createWatcher, startUnits } from "../../units";
import type { ReactiveTableState } from "../types";
import type { TableChartOptions } from "./chart";
import { totalOf, type GroupingTexts } from "./texts";

/** What a choice of `byChoices` can have of its own. */
type OwnOptions = Pick<TableChartOptions, "type" | "sort" | "limit" | "trend">;

/** A field to choose in a chart, alone or with what is different for it. */
export type ChartByChoice = string | GroupingField | ({ by: string | GroupingField } & OwnOptions);

/**
 * A total to choose in a chart, alone or with a name of the app for it: `{ total: "total", label:
 * "Revenue" }`. Without one it is called after its field.
 */
export type ChartTotalChoice =
  | string
  | GroupingTotal
  | { total: string | GroupingTotal; label?: string | undefined };

/** One entry of the menu of a chart. */
export interface ChartChoice {
  /** `country`, `soldAt:quarter`; of a total `sum(revenue)`. */
  key: string;
  /** The label of the field; of a total its own one, or as in the title, "Average price". */
  label: string;
  /** The period of a field, "Quarter". */
  period?: string;
  isChosen: boolean;
}

/** What the user can change in a chart. */
export interface ChartChoicesPart {
  /**
   * The fields of `byChoices` that this user may see, for a menu of your own. None is chosen while
   * the chart has a `by` that is not among them.
   */
  byChoices: ComputedRef<ChartChoice[]>;
  /** The same for `totalChoices`. */
  totalChoices: ComputedRef<ChartChoice[]>;
  /** Shows the total by another field: the `key` of one of `byChoices`. The filters stay. */
  setBy: (key: string) => void;
  /** Shows another total: the `key` of one of `totalChoices`. */
  setTotal: (key: string) => void;
}

/** One list of the menu that `<AsChart>` has at its title. */
export interface ChartMenuPart {
  label: string;
  choices: ChartChoice[];
  set: (key: string) => void;
}

/** The lists where there is something to choose; none: the title is no button. */
export function chartMenu(
  chart: {
    byChoices: ChartChoice[];
    totalChoices: ChartChoice[];
  } & Pick<ChartChoicesPart, "setBy" | "setTotal">,
  t: UiT,
): ChartMenuPart[] {
  const { byChoices, totalChoices, setBy, setTotal } = chart;
  return [
    { label: t("UI_CHART_MENU_BY"), choices: byChoices, set: setBy },
    { label: t("UI_CHART_MENU_TOTAL"), choices: totalChoices, set: setTotal },
  ].filter(({ choices }) => choices.some(({ isChosen }) => !isChosen));
}

/** What the page calls the values of a field, where they can be that by its type. */
export function textPeriodOf(
  by: TableChartOptions["by"],
  column: ColumnDef | undefined,
): PeriodUnit | undefined {
  const unit = typeof by === "object" ? by.period : undefined;
  return unit && column && canBePeriods(column, unit) ? unit : undefined;
}

/** A choice this user can take. */
interface Entry<C> {
  key: string;
  label: string;
  period?: string;
  /** As the app gave it. */
  choice: C;
}

interface MenuOptions<C, V> {
  /** The one the app names, which may change at any time. */
  given: () => V | undefined;
  choices: () => readonly C[] | undefined;
  /** What the app would have named for it. */
  valueOf: (choice: C) => V;
  /** `undefined`: this user has no such field. */
  read: (choice: C) => Entry<C> | undefined;
  picked: Ref<string | undefined>;
  /** The app wants to hear of another one. */
  told: () => ((value: V) => void) | undefined;
  /** The table knows its fields. */
  isKnown: () => boolean;
}

/** One of the two lists of a chart: what is in it, and which one is shown. */
function createMenu<C, V extends C>(options: MenuOptions<C, V>) {
  const { given, choices, read, valueOf, picked, told, isKnown } = options;
  const isOffered = () => !!choices()?.length;
  /** What the app named at the start, or since: what counts while the user has chosen nothing. */
  const first = shallowRef<V | undefined>(given());

  const list = computed(() => {
    const found = new Map<string, Entry<C>>();
    for (const choice of choices() ?? []) {
      const entry = read(choice);
      if (!entry) continue;
      if (!found.has(entry.key)) found.set(entry.key, entry);
      else if (DEV) warnTwice(entry.key);
    }
    return [...found.values()];
  });
  const inList = (key: string | undefined) => list.value.find((one) => one.key === key);
  const entryOf = (value: V | undefined) => (value === undefined ? undefined : read(value));
  const start = computed(() => {
    const own = entryOf(isOffered() ? first.value : given());
    return (own && (inList(own.key) ?? own)) ?? list.value[0];
  });
  const now = computed(() => inList(picked.value) ?? start.value);

  /** The start is no choice: an address or a view does not name it. */
  function pick(key: string): void {
    picked.value = key === start.value?.key ? undefined : key;
  }

  const units: Unit[] = [
    // The app names another one: that is what the chart shows from now on.
    createWatcher(
      () => JSON.stringify(given() ?? null),
      () => {
        const next = given();
        const own = entryOf(next);
        if (own && own.key === now.value?.key) return;
        if (own && inList(own.key)) pick(own.key);
        else {
          first.value = next;
          if (isKnown()) picked.value = undefined;
        }
      },
      { flush: "sync" },
    ),
    // Chosen here, or by an address or a view: the app hears of it.
    {
      start: () =>
        watch(
          () => (isOffered() ? now.value?.key : undefined),
          (key, before) => {
            // A chart that comes later on a page, too: the choice may be older than it.
            const isNews = before !== undefined || key === picked.value;
            if (key === undefined || !isNews || key === entryOf(given())?.key) return;
            told()?.(valueOf(now.value!.choice));
          },
          { immediate: true },
        ),
    },
  ];

  return {
    now,
    /** Also before the table knows its fields, and for a user who may see none of them. */
    value: (): V | undefined => {
      const [choice] = choices() ?? [];
      if (now.value) return valueOf(now.value.choice);
      return given() ?? (choice === undefined ? undefined : valueOf(choice));
    },
    list: computed(() =>
      list.value.map(({ key, label, period }): ChartChoice => {
        const isChosen = key === now.value?.key;
        return { key, label, ...(period && { period }), isChosen };
      }),
    ),
    /** Those the app offers or names and this user does not have. */
    hidden(): V[] {
      const named = isOffered() ? given() : undefined;
      const all = [...(choices() ?? []).map(valueOf), ...(named === undefined ? [] : [named])];
      const out = new Map(all.filter((one) => !read(one)).map((one) => [JSON.stringify(one), one]));
      return [...out.values()];
    },
    set(this: void, key: string) {
      const entry = inList(key);
      if (!entry || key === now.value?.key) return;
      const tell = told();
      // The app holds it: it comes back as the one the app names.
      if (tell && given() !== undefined) tell(valueOf(entry.choice));
      else pick(key);
    },
    units,
  };
}

const warned = new Set<string>();
function warnTwice(key: string): void {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`[atscript-ui] The choices of a chart have "${key}" twice: the first one counts.`);
}

const isWithOwn = (
  choice: ChartByChoice,
): choice is Exclude<ChartByChoice, string | GroupingField> =>
  typeof choice === "object" && "by" in choice;

const isWithLabel = (
  choice: ChartTotalChoice,
): choice is Exclude<ChartTotalChoice, string | GroupingTotal> =>
  typeof choice === "object" && "total" in choice;

/** Says which names there are. Two charts with one name share the choice: seldom what is meant. */
function createNameWatcher({ grouped }: ReactiveTableState, name: () => string | undefined): Unit {
  const { chartNames } = grouped;
  const count = (of: string, by: 1 | -1) => {
    const next = new Map(chartNames.value);
    const amount = (next.get(of) ?? 0) + by;
    if (amount > 0) next.set(of, amount);
    else next.delete(of);
    chartNames.value = next;
  };
  return {
    start() {
      let last: string | undefined;
      const stop = watch(
        name,
        (next) => {
          if (last) count(last, -1);
          if (next) count(next, 1);
          last = next;
          if (!DEV || !next) return;
          // One that goes in the same moment does not count.
          void nextTick(() => {
            if (last !== next || (chartNames.value.get(next) ?? 0) < 2 || toldNames.has(next))
              return;
            toldNames.add(next);
            console.warn(
              `[atscript-ui] Two charts of a table have the name "${next}": what the user chooses in ` +
                "one, the other shows too, where it offers that.",
            );
          });
        },
        { immediate: true },
      );
      return () => {
        stop();
        if (last) count(last, -1);
        last = undefined;
      };
    },
  };
}
const toldNames = new Set<string>();

/** What a chart shows of what the app offers. */
export interface ChartChoices extends Unit, ChartChoicesPart {
  /** The options of the app for the field and the total of now. */
  options: ComputedRef<TableChartOptions>;
  /** Whether the app itself has asked for `name` with this field: it hears why it does not fit. */
  isOfApp: (name: keyof OwnOptions) => boolean;
  /** The user chooses the total here. */
  hasTotals: () => boolean;
  /** What a total is called here: "Revenue", "Average price". */
  phrase: (total: GroupingTotal) => string;
  /** Tells of the choices that this user does not have. */
  report: () => void;
}

export function createChartChoices(
  state: ReactiveTableState,
  texts: GroupingTexts,
  options: () => TableChartOptions,
): ChartChoices {
  const { grouped } = state;
  const held = shallowRef<ChartPick>({});
  /** With a `name` in the state of the table, for the address and the saved views. */
  const picked = computed<ChartPick>({
    get() {
      const { name } = options();
      return name ? (state.charts.value[name] ?? {}) : held.value;
    },
    set(next) {
      const { name } = options();
      if (!name) {
        held.value = next;
        return;
      }
      const { [name]: _, ...others } = state.charts.value;
      const isNone = next.by === undefined && next.total === undefined;
      state.charts.value = isNone ? others : { ...others, [name]: next };
    },
  });
  const isKnown = () => !!state.grouping.value;
  const part = (name: keyof ChartPick) =>
    computed<string | undefined>({
      get: () => picked.value[name],
      set(key) {
        if (picked.value[name] === key) return;
        const { [name]: _, ...others } = picked.value;
        picked.value = key === undefined ? others : { ...others, [name]: key };
      },
    });

  const by = createMenu<ChartByChoice, string | GroupingField>({
    given: () => options().by,
    choices: () => options().byChoices,
    valueOf: (choice) => (isWithOwn(choice) ? choice.by : choice),
    picked: part("by"),
    told: () => options().onByChange,
    isKnown,
    read(choice) {
      const wanted = isWithOwn(choice) ? choice.by : choice;
      const [level] = isKnown() ? grouped.resolve({ by: [wanted], totals: [] }).by : [];
      if (!level) return undefined;
      const column = state.tableDef.value?.columns.find(({ path }) => path === level.field);
      const period = level.period ?? textPeriodOf(wanted, column);
      return {
        key: levelKey({ field: level.field, period }),
        label: texts.label(level.field),
        ...(period && { period: texts.period(period) }),
        choice,
      };
    },
  });

  const total = createMenu<ChartTotalChoice, string | GroupingTotal>({
    given: () => options().total,
    choices: () => options().totalChoices,
    valueOf: (choice) => (isWithLabel(choice) ? choice.total : choice),
    picked: part("total"),
    told: () => options().onTotalChange,
    isKnown,
    read(choice) {
      const { total: named, label } = isWithLabel(choice) ? choice : { total: choice };
      const wanted = isKnown() ? [totalOf(state, named)] : [];
      const [found] = wanted.length > 0 ? grouped.resolve({ by: [], totals: wanted }).totals : [];
      return found && { key: totalKey(found), label: label ?? texts.phrase(found), choice };
    },
  });

  const own = computed<OwnOptions>(() => {
    const choice = by.now.value?.choice;
    return choice && isWithOwn(choice) ? choice : {};
  });

  return {
    options: computed(() => {
      const all = options();
      const { type, sort, limit, trend } = own.value;
      return {
        ...all,
        by: by.value(),
        total: total.value(),
        type: type ?? all.type,
        sort: sort ?? all.sort,
        limit: limit ?? all.limit,
        trend: trend ?? all.trend,
      };
    }),
    isOfApp: (name) => !options().byChoices?.length || own.value[name] !== undefined,
    hasTotals: () => !!options().totalChoices?.length,
    phrase(of) {
      const key = totalKey(of);
      return total.list.value.find((one) => one.key === key)?.label ?? texts.phrase(of);
    },
    report() {
      const hidden = { by: by.hidden(), totals: total.hidden().map((one) => totalOf(state, one)) };
      if (hidden.by.length + hidden.totals.length > 0) grouped.report(hidden);
    },
    byChoices: by.list,
    totalChoices: total.list,
    setBy: by.set,
    setTotal: total.set,
    start: () =>
      startUnits([createNameWatcher(state, () => options().name), ...by.units, ...total.units]),
  };
}
