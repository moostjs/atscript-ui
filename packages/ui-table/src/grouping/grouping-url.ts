import type { PeriodUnit, TotalFn } from "@atscript/ui";
import type { FilterExpr } from "@uniqu/core";
import type { UnsupportedFilter } from "../filters/uniquery-to-filters";
import type { GroupingField, GroupingSort, GroupingTotal, TableGrouping } from "./types";

/** What an address says about the groups. A key it does not have is missing here. */
export interface GroupingUrl {
  by?: GroupingField[];
  totals?: GroupingTotal[];
  /** `null`: the address has both other keys, as a table writes them, and no sort. */
  sort?: GroupingSort | null;
}

/** Reads the parsed controls of an address; {@link readGroupingUrl} is the one there is. */
export type GroupingUrlReader = (controls: object) => {
  grouping?: GroupingUrl;
  unsupported: UnsupportedFilter[];
};

const FNS: Record<TotalFn, true> = {
  sum: true,
  avg: true,
  min: true,
  max: true,
  count: true,
  countDistinct: true,
};
const PERIODS: Record<PeriodUnit, true> = {
  hour: true,
  day: true,
  week: true,
  month: true,
  quarter: true,
  year: true,
};

const LEVEL = /^([^\s,:()*]+)(?::(\w+))?$/;
const TOTAL = /^(\w+)\(([^\s,:()*]+|\*)\)$/;

function readLevel(text: string): GroupingField | undefined {
  const [, field, period] = LEVEL.exec(text) ?? [];
  if (!field || (period !== undefined && !Object.hasOwn(PERIODS, period))) return undefined;
  return period ? { field, period: period as PeriodUnit } : { field };
}

function readTotal(text: string): GroupingTotal | undefined {
  const [, fn, field] = TOTAL.exec(text) ?? [];
  if (!fn || !field || !Object.hasOwn(FNS, fn)) return undefined;
  return field === "*" && fn !== "count" ? undefined : { fn: fn as TotalFn, field };
}

function readSort(text: string): GroupingSort | undefined {
  const direction = text.startsWith("-") ? "desc" : "asc";
  const what = text.replace(/^-/, "");
  if (what === "group") return { direction };
  const total = readTotal(what);
  return total && { total, direction };
}

/**
 * Reads `$group`, `$totals` and `$groupSort` from the parsed controls of an address. Broken entries
 * are left out and reported; a key with nothing else in it counts as missing. Never throws.
 */
export const readGroupingUrl: GroupingUrlReader = (controls) => {
  const unsupported: UnsupportedFilter[] = [];
  const read = <T>(key: string, readOne: (text: string) => T | undefined): T[] | undefined => {
    const value = (controls as Record<string, unknown>)[key];
    if (typeof value !== "string") return undefined;
    const out: T[] = [];
    const texts = value.split(",").filter(Boolean);
    for (const text of texts) {
      const one = readOne(text);
      if (one) out.push(one);
      else {
        const raw = `${key}=${text}`;
        unsupported.push({ reason: "syntax", expr: {} as FilterExpr, fields: [], raw });
      }
    }
    return out.length > 0 || texts.length === 0 ? out : undefined;
  };

  const by = read("$group", readLevel);
  const totals = read("$totals", readTotal);
  const [sort] = read("$groupSort", readSort) ?? [];
  const grouping: GroupingUrl = { ...(by && { by }), ...(totals && { totals }) };
  if (sort) grouping.sort = sort;
  else if (by && totals && !("$groupSort" in controls)) grouping.sort = null;
  return Object.keys(grouping).length > 0 ? { grouping, unsupported } : { unsupported };
};

/** Lays what an address says over the current grouping; what it does not name stays. */
export function applyGroupingUrl(current: TableGrouping, url: GroupingUrl): TableGrouping {
  const sort = url.sort === undefined ? current.sort : url.sort;
  return {
    by: url.by ?? current.by,
    totals: url.totals ?? current.totals,
    ...(sort && { sort }),
  };
}
