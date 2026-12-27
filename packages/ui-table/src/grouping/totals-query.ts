import {
  extractFieldLiteralOptions,
  mergeFilters,
  splitDecimalString,
  stableValueKey,
  str,
  type ColumnDef,
  type TableDef,
} from "@atscript/ui";
import type { AggregateQuery, FilterExpr } from "@uniqu/core";
import { getCellValue } from "../cells/cell-text";
import { valuesOfExpr } from "../filters/amount-filter";
import type { SelectionQuery } from "../selection/selection-fns";
import {
  groupFilter,
  groupsFilter,
  periodWeekStart,
  periodZone,
  type PeriodClock,
} from "./group-filter";
import { totalKey } from "./grouping-to-url";
import { measureRefs } from "./normalize";
import type { GroupingField, GroupingSort, GroupingTotal, GroupStep } from "./types";

type Row = Record<string, unknown>;

/** What the queries read of a table definition. */
export type TotalsSource = Pick<TableDef, "columns" | "flatMap">;

/** Where a level of groups is, which decides whether an amount has one currency there. */
export interface TotalsPlace {
  /** Which rows: `selectionQueryOf` of the table's query. */
  scope: SelectionQuery;
  /** The path of the group the level is in, from the top. */
  parent?: readonly GroupStep[];
  /** Currency and unit fields with one value in all rows of the scope: {@link TotalsPage.settled}. */
  settled?: readonly string[];
}

/** One level of groups, or without `by` one line of totals over all rows. */
export interface TotalsInput extends TotalsPlace {
  totals: readonly GroupingTotal[];
  by?: GroupingField;
  /** A total that cannot be sorted by ({@link totalSortIssue}) leaves the order by the group. */
  sort?: GroupingSort;
  limit?: number;
  skip?: number;
  clock?: PeriodClock;
}

/** One value of a total; `refs` has its currency or unit by field, where another field holds it. */
export interface TotalEntry {
  value: unknown;
  refs?: Row;
}

/** A group with its totals by {@link totalKey}: one entry, or one per currency or unit. */
export interface TotalsGroup {
  /** From the top down; that of the parent for the line over all rows. */
  path: GroupStep[];
  totals: Record<string, TotalEntry[]>;
}

export interface TotalsPage {
  groups: TotalsGroup[];
  /** There are groups behind these. */
  more: boolean;
  /**
   * Of the line over all rows: the currency and unit fields that have one value in them. A filter
   * such as "contains EUR" may leave one currency without naming it; give them to the levels.
   */
  settled?: string[];
  /**
   * What the input gave as `settled` is not so any more, and this page was loaded without it: a
   * currency came in since. Leave it out for the other pages of the level, whose order goes by it.
   */
  isUnsettled?: boolean;
}

/** Why the groups of a level cannot be sorted by a total: its values have several of them. */
export type TotalSortIssue = "currencies" | "units";

// ── Names ────────────────────────────────────────────────────

/**
 * The names of computed values in the answers: letters, digits and `_`, made of what they are, and
 * none that a field of the table has (in any case: some databases do not tell `A` from `a`).
 */
export function createNames(source: TotalsSource): (...parts: string[]) => string {
  const taken = new Set<string>();
  for (const path of source.flatMap.keys()) taken.add(path.toLowerCase());
  for (const { path } of source.columns) taken.add(path.toLowerCase());
  return (...parts) => {
    const base = parts.join("_").replace(/\W/g, "_");
    let name = base;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base}_${n}`;
    taken.add(name.toLowerCase());
    return name;
  };
}

// ── Currencies and units ─────────────────────────────────────

const columnOf = (source: TotalsSource, path: string): ColumnDef | undefined =>
  source.columns.find((c) => c.path === path);

const refsOf = (source: TotalsSource, { field }: GroupingTotal): string[] => {
  const column = columnOf(source, field);
  return column ? measureRefs(column) : [];
};

/** Those of `refs` that can have more than one value in the groups of a place. */
function openRefs(
  source: TotalsSource,
  refs: readonly string[],
  { scope, parent = [], settled = [] }: TotalsPlace,
): string[] {
  return refs.filter(
    (field) =>
      !settled.includes(field) &&
      !parent.some((s) => s.field === field && !s.period) &&
      !onlyValueOf(source, field, scope.filter),
  );
}

/**
 * The one value a field can have in the rows of `filter`, by the filter or by its type.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function onlyValueOf(
  source: TotalsSource,
  field: string,
  filter: FilterExpr | undefined,
): { value: unknown } | undefined {
  const named = new Set(valuesOfExpr(filter, field));
  if (named.size === 1) return { value: [...named][0] };
  const prop = source.flatMap.get(field);
  const literals = prop && extractFieldLiteralOptions(prop);
  if (literals?.length !== 1 || columnOf(source, field)?.nullable !== false) return undefined;
  return { value: literals[0]!.value };
}

/**
 * Why the groups of a place cannot be sorted by `total`; `undefined` when they can. An amount can
 * when one currency is left: by the filter, by a group above or by `settled`.
 */
export function totalSortIssue(
  source: TotalsSource,
  total: GroupingTotal,
  place: TotalsPlace,
): TotalSortIssue | undefined {
  const open = openRefs(source, refsOf(source, total), place);
  if (open.length === 0) return undefined;
  // The currency comes first (`measureRefs`).
  const isCurrency = columnOf(source, total.field)?.currencyRefField !== undefined;
  return isCurrency && open.includes(refsOf(source, total)[0]!) ? "currencies" : "units";
}

// ── Queries ──────────────────────────────────────────────────

/** The totals of one query, all grouped by the same currency and unit fields. */
interface TotalsPart {
  refs: string[];
  totals: { key: string; alias: string; total: GroupingTotal }[];
}

/** The queries of a {@link TotalsInput} and how their answers are read; {@link loadTotals} runs it. */
export interface TotalsPlan {
  /**
   * The groups of the page, with the totals that need no currency. `undefined` for the line over
   * all rows when every total needs one.
   */
  first?: AggregateQuery;
  readFirst: (rows: readonly Row[]) => TotalsPage;
  /** Whether a group stands in this answer of `first` more than once, also behind the page. */
  hasDoubles: (rows: readonly Row[]) => boolean;
  /** The totals per currency or unit of exactly these groups: one query per kind. */
  rest: (groups: readonly TotalsGroup[]) => AggregateQuery[];
  /**
   * Adds the answers of `rest(groups)` to the groups. Gives those with a row whose group is not
   * certain, without its totals: ask for each of them alone, then nothing has to be matched.
   */
  addRest: (
    groups: readonly TotalsGroup[],
    answers: readonly (readonly Row[])[],
  ) => ReadonlySet<TotalsGroup>;
  /** The fields that have one value in these answers. */
  settledIn: (answers: readonly (readonly Row[])[]) => string[];
}

/**
 * The queries for one level of groups. A page is cut by groups, never by currencies: the first query
 * has one result per group, and those of `rest` have the amounts of exactly these groups.
 */
export function planTotals(source: TotalsSource, input: TotalsInput): TotalsPlan {
  const { scope, by, parent = [], clock = {}, limit, skip } = input;
  const nameOf = createNames(source);
  const groupName = by && (by.period ? nameOf("by", by.period, by.field) : by.field);

  const main: TotalsPart = { refs: [], totals: [] };
  const parts = new Map<string, TotalsPart>();
  const aliases = new Map<string, string>();
  for (const total of input.totals) {
    const key = totalKey(total);
    if (aliases.has(key)) continue;
    const alias = nameOf(total.fn, total.field === "*" ? "rows" : total.field);
    aliases.set(key, alias);
    const refs = refsOf(source, total);
    let part = main;
    // The line over all rows is one result, also without rows: nothing else can be in its groups.
    if (refs.length > 0 && (!by || openRefs(source, refs, input).some((f) => f !== groupName))) {
      const id = refs.join();
      part = parts.get(id) ?? { refs, totals: [] };
      parts.set(id, part);
    } else {
      for (const field of refs) if (!main.refs.includes(field)) main.refs.push(field);
    }
    part.totals.push({ key, alias, total });
  }
  const others = [...parts.values()];

  const query = (part: TotalsPart, filter: FilterExpr | undefined): AggregateQuery => {
    const refs = part.refs.filter((field) => field !== groupName);
    const groups = groupName ? [groupName, ...refs] : refs;
    const $select: NonNullable<AggregateQuery["controls"]["$select"]> = [...groups];
    if (by?.period) {
      $select[0] = {
        $bucket: by.period,
        $field: by.field,
        $tz: periodZone(clock),
        ...(by.period === "week" && { $weekStart: periodWeekStart(clock) }),
        $as: groupName!,
      };
    }
    for (const { alias, total } of part.totals) {
      $select.push({ $fn: total.fn as "count", $field: total.field, $as: alias });
    }
    const controls: AggregateQuery["controls"] = { $groupBy: groups, $select };
    if (groups.length > 0) controls.$sort = Object.fromEntries(groups.map((g) => [g, 1 as const]));
    if (scope.search) {
      Object.assign(controls, { $search: scope.search }, scope.index && { $index: scope.index });
    }
    return { filter: filter ?? {}, controls };
  };

  const rows = mergeFilters(scope.filter, groupFilter(parent, clock));
  const first = by || main.totals.length > 0 ? query(main, rows) : undefined;
  if (by && first) {
    const { controls } = first;
    controls.$sort = sortOf(controls.$sort!, input.sort, (total) =>
      totalSortIssue(source, total, input) ? undefined : aliases.get(totalKey(total)),
    );
    if (limit !== undefined) controls.$limit = limit + 1;
    if (skip) controls.$skip = skip;
  }

  const valueOf = (row: Row): unknown =>
    (by!.period ? row[groupName!] : getCellValue(row, by!.field)) ?? null;
  const addEntries = (group: TotalsGroup, row: Row, part: TotalsPart) => {
    for (const { key, alias, total } of part.totals) {
      const value = row[alias] ?? null;
      const refs = refsOf(source, total).map((field) => [field, refValue(row, field)]);
      group.totals[key]!.push(refs.length ? { value, refs: Object.fromEntries(refs) } : { value });
    }
  };

  return {
    first,
    readFirst(answer) {
      const more = by !== undefined && limit !== undefined && answer.length > limit;
      const page = !by ? [answer[0] ?? {}] : more ? answer.slice(0, limit) : answer;
      const groups = page.map((row) => {
        const path = by ? [...parent, { ...by, value: valueOf(row) }] : [...parent];
        const group: TotalsGroup = { path, totals: {} };
        for (const key of aliases.keys()) group.totals[key] = [];
        addEntries(group, row, main);
        return group;
      });
      return { groups, more };
    },
    hasDoubles: (answer) =>
      by !== undefined &&
      new Set(answer.map((row) => stableValueKey(valueOf(row)))).size < answer.length,
    rest(groups) {
      if (groups.length === 0) return [];
      const values = groups.map((g) => g.path.at(-1)?.value);
      const own = by && groupsFilter(by, values, clock);
      // All months of a year in a filter for that year: once is enough.
      const filter = own && !hasClause(rows, own) ? mergeFilters(rows, own) : rows;
      return others.map((part) => query(part, filter));
    },
    addRest(groups, answers) {
      const unsure = new Set<TotalsGroup>();
      if (groups.length === 0) return unsure;
      const isOne = groups.length === 1;
      const find = isOne ? undefined : createFinder(groups, columnOf(source, by!.field));
      for (const [i, part] of others.entries()) {
        const found = new Map<TotalsGroup, Row[]>(groups.map((g) => [g, []]));
        for (const row of answers[i]!) {
          const matches = find ? find(valueOf(row)) : groups;
          const lines = matches.length === 1 ? found.get(matches[0]!)! : undefined;
          // A second row with the same currency was another group in this answer; never add it up.
          if (lines && (isOne || !lines.some((l) => sameRefs(l, row, part.refs)))) lines.push(row);
          else for (const group of matches.length > 0 ? matches : groups) unsure.add(group);
        }
        for (const [group, lines] of found) {
          for (const { key } of part.totals) group.totals[key] = [];
          for (const row of lines) if (hasTotals(row, part)) addEntries(group, row, part);
        }
      }
      for (const group of unsure) {
        for (const part of others) for (const { key } of part.totals) group.totals[key] = [];
      }
      return unsure;
    },
    settledIn(answers) {
      const seen = new Map<string, Set<unknown>>();
      for (const [i, { refs }] of others.entries()) {
        for (const field of refs) {
          const values = seen.get(field) ?? new Set();
          for (const row of answers[i]!) values.add(refValue(row, field));
          seen.set(field, values);
        }
      }
      return [...seen].filter(([, values]) => values.size === 1).map(([field]) => field);
    },
  };
}

/** Whether `filter` says `clause` already, word for word, as one of what has to hold. */
function hasClause(filter: FilterExpr | undefined, clause: FilterExpr): boolean {
  const { $and = [], ...rest } = (filter ?? {}) as { $and?: FilterExpr[] };
  const key = stableValueKey(clause);
  return [...$and, rest].some((one) => stableValueKey(one) === key);
}

/** The order of a level: by the total if it can be, and always by the group, or pages overlap. */
function sortOf(
  byGroup: Record<string, 1 | -1>,
  sort: GroupingSort | undefined,
  aliasOf: (total: GroupingTotal) => string | undefined,
): Record<string, 1 | -1> {
  const direction = sort?.direction === "desc" ? -1 : 1;
  if (sort?.total) {
    const alias = aliasOf(sort.total);
    return alias ? { [alias]: direction, ...byGroup } : byGroup;
  }
  return { ...byGroup, [Object.keys(byGroup)[0]!]: direction };
}

/**
 * Whether all groups of a level, the other way round, stand as the server sorts them the other way:
 * by `total`, or without it by the group. Not where only the server knows the order: a group or a
 * total without a value, which each database puts elsewhere, and equal totals, which stay in the
 * order of their groups. Totals that are no numbers may be equal for the database alone.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function canReverse(
  source: TotalsSource,
  groups: readonly TotalsGroup[],
  total?: GroupingTotal,
): boolean {
  if (groups.length < 2) return true;
  if (!total) return groups.every(({ path }) => (path.at(-1)!.value ?? null) !== null);
  const kind = columnOf(source, total.field)?.valueKind;
  const isExact = kind === "decimal" || kind === "long";
  const seen = new Set<unknown>();
  return groups.every(({ totals }) => {
    const entries = totals[totalKey(total)] ?? [];
    const value = entries.length === 1 ? entries[0]!.value : undefined;
    const isNumber = typeof value === "number" || (isExact && typeof value === "string");
    if (!isNumber) return false;
    const key = numberText(String(value));
    return !seen.has(key) && !!seen.add(key);
  });
}

// ── Reading the answers ──────────────────────────────────────

const refValue = (row: Row, field: string): unknown => getCellValue(row, field) ?? null;

const sameRefs = (a: Row, b: Row, refs: readonly string[]): boolean =>
  refs.every((field) => refValue(a, field) === refValue(b, field));

/** Whether a currency has anything in the group: rows without the amount make no line of their own. */
const hasTotals = (row: Row, part: TotalsPart): boolean =>
  part.totals.some(({ alias, total: { fn } }) =>
    fn === "count" || fn === "countDistinct"
      ? Number(row[alias]) > 0
      : (row[alias] ?? null) !== null,
  );

/**
 * Finds the groups a row can belong to by its value. MySQL, MariaDB and SQL Server put `Berlin` and
 * `berlin` into one group and may name either in each answer: exact first, then without case, then
 * without accents. Several groups when it is not certain, none when nothing fits.
 */
function createFinder(
  groups: readonly TotalsGroup[],
  column: ColumnDef | undefined,
): (value: unknown) => readonly TotalsGroup[] {
  const isExact = column?.valueKind === "decimal" || column?.valueKind === "long";
  const readings: ((text: string) => string)[] = [
    (text) => (isExact ? numberText(text) : text),
    foldCase,
    (text) => foldCase(text.normalize("NFKD").replace(/\p{M}/gu, "")),
  ];
  const steps = readings.map((read) => {
    const keyOf = (value: unknown) => (typeof value === "string" ? read(value) : value);
    const index = new Map<unknown, TotalsGroup[]>();
    for (const group of groups) {
      const key = keyOf(group.path.at(-1)!.value);
      const same = index.get(key);
      if (same) same.push(group);
      else index.set(key, [group]);
    }
    return { keyOf, index };
  });
  return (value) => {
    for (const { keyOf, index } of steps) {
      const matches = index.get(keyOf(value));
      if (matches) return matches;
    }
    return [];
  };
}

/** Text as a comparison without case reads it: `ß` is `ss`, spaces at the end do not count. */
const foldCase = (text: string): string => text.toUpperCase().toLowerCase().trimEnd();

/** `9.50` and `9.5` are one value. */
export function numberText(text: string): string {
  const { sign, integer, decimal } = splitDecimalString(text);
  return `${sign}${integer}.${decimal.replace(/0+$/, "")}`;
}

// ── All of it ────────────────────────────────────────────────

/**
 * Loads one level of groups, or without `by` the line over all rows; `run` sends a query
 * (`client.aggregate`). An amount is never left out: where the database names a group differently in
 * two answers and it is not certain which one it is, the groups in question are asked one by one.
 * Groups with very long names are asked for in several queries.
 */
export async function loadTotals(
  source: TotalsSource,
  input: TotalsInput,
  run: (query: AggregateQuery) => Promise<readonly Row[]>,
): Promise<TotalsPage> {
  const plan = planTotals(source, input);
  const ask = (groups: readonly TotalsGroup[]) => Promise.all(plan.rest(groups).map(run));

  if (!input.by) {
    const line = plan.readFirst([]).groups;
    const [rows, answers] = await Promise.all([plan.first ? run(plan.first) : [], ask(line)]);
    const page = plan.readFirst(rows);
    plan.addRest(page.groups, answers);
    return { ...page, settled: plan.settledIn(answers) };
  }

  const rows = await run(plan.first!);
  // A second currency came in after `settled` was read, and cuts the groups.
  if (input.settled?.length && plan.hasDoubles(rows)) {
    const whole = await loadTotals(source, { ...input, settled: undefined }, run);
    return { ...whole, isUnsettled: true };
  }
  const page = plan.readFirst(rows);
  await Promise.all(
    addressParts(page.groups).map(async (groups) => {
      for (const group of plan.addRest(groups, await ask(groups))) {
        plan.addRest([group], await ask([group]));
      }
    }),
  );
  return page;
}

/** The names of the groups stand in the address, and servers refuse one of 16 KB with its headers. */
const MAX_NAMES_LENGTH = 4000;

/** `groups` in parts whose names, written in an address, are not too long together. */
export function addressParts(groups: readonly TotalsGroup[]): TotalsGroup[][] {
  const parts: TotalsGroup[][] = [];
  let length = Infinity;
  for (const group of groups) {
    const own = encodeURIComponent(str(group.path.at(-1)!.value)).length + 3;
    if (length + own > MAX_NAMES_LENGTH) {
      parts.push([]);
      length = 0;
    }
    parts.at(-1)!.push(group);
    length += own;
  }
  return parts;
}
