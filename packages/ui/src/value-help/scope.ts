import type { FilterExpr } from "@atscript/db-client";
import { mergeFilters } from "../shared/merge-filters";
import { readsField, type ResolvedValueHelp } from "./resolve";
import type { ValueHelpInfo } from "./types";

/** The scope a picker of a form queries with: the binding's filter with its host values. */
export interface ValueHelpScope {
  /** `info.filter` AND'd with a `target = value` condition per host value; `undefined`: none. */
  filter?: FilterExpr;
  /** `info.pinned` plus the targets a host value pins — constant in the picker. */
  pinned: string[];
}

/** One value a pick writes into a sibling field (`@ui.valueHelp.fill`). */
export interface ValueHelpFillWrite {
  local: string;
  value: unknown;
}

/**
 * A host value the picker can filter by: one scalar. Empty (`undefined`,
 * `null`, `""`) or anything else (an array, an object) leaves the condition out.
 */
function isHostValue(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return false;
  return typeof value !== "object";
}

/**
 * The scope of a form picker: the binding's literal `filter`
 * with a `target = value` condition per host reference whose sibling field
 * holds one value — read through `read(local)`, the form's sibling value —
 * and the fields those values pin. A host field that is empty leaves its
 * condition out (a wider picker); the value is sent as the form holds it.
 * Without host references this is `{ filter: info.filter, pinned: info.pinned }`.
 */
export function valueHelpScope(
  info: ValueHelpInfo,
  read: (local: string) => unknown,
): ValueHelpScope {
  const pinned = [...(info.pinned ?? [])];
  const conditions: FilterExpr[] = [];
  for (const { target, local } of info.hostFilter ?? []) {
    const value = read(local);
    if (!isHostValue(value)) continue;
    conditions.push({ [target]: value } as FilterExpr);
    if (!pinned.includes(target)) pinned.push(target);
  }
  const filter = mergeFilters(info.filter, ...conditions);
  return { ...(filter && { filter }), pinned };
}

/**
 * What a pick of `row` writes into sibling fields (`@ui.valueHelp.fill`):
 * `row[target]` per fill, in declaration order. A field the row does not have is left out, so
 * its target keeps its value; one that is there and `null` empties the target. With `resolved`,
 * so is a field the dictionary's `/meta` does not list.
 */
export function valueHelpFills(
  info: ValueHelpInfo,
  row: Record<string, unknown>,
  resolved?: ResolvedValueHelp | null,
): ValueHelpFillWrite[] {
  return (info.fill ?? []).flatMap(({ local, target }) =>
    Object.hasOwn(row, target) && (!resolved || readsField(resolved, target))
      ? [{ local, value: row[target] }]
      : [],
  );
}
