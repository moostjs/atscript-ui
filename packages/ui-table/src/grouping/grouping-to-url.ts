import type { GroupingField, GroupingTotal, TableGrouping } from "./types";

// A module of its own: every table that writes an address loads it.

/** A total as text: `sum(revenue)`, `count(*)`. */
export const totalKey = (total: GroupingTotal): string => `${total.fn}(${total.field})`;

/**
 * A level as text: `country`, `soldAt:month`.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export const levelKey = ({ field, period }: GroupingField): string =>
  period ? `${field}:${period}` : field;

/**
 * A grouping as the address has it: `$group=country,soldAt:month&$totals=sum(revenue),count(*)`,
 * with `&$groupSort=-sum(revenue)` (`-group` for the groups themselves) when it has a sort.
 */
export function groupingToUrl({ by, totals, sort }: TableGrouping): string {
  const parts = [
    `$group=${by.map((level) => levelKey({ ...level, field: name(level.field) })).join()}`,
    `$totals=${totals.map(totalText).join()}`,
  ];
  if (sort) {
    const sign = sort.direction === "desc" ? "-" : "";
    parts.push(`$groupSort=${sign}${sort.total ? totalText(sort.total) : "group"}`);
  }
  return parts.join("&");
}

const name = (field: string): string => encodeURIComponent(field);
const totalText = ({ fn, field }: GroupingTotal): string => totalKey({ fn, field: name(field) });
