import { str } from "@atscript/ui";
import { loadRefs, onlyValueOf, type SelectionQuery } from "@atscript/ui-table";
import type { AggregateQuery } from "@uniqu/core";
import { shallowRef, type ShallowRef } from "../../reactivity";
import type { ReactiveTableState } from "../types";
import { requestShareOf } from "./request-share";
import { roundOf, type Round } from "./rounds";

type Row = Record<string, unknown>;
export type Ask = (query: AggregateQuery) => Promise<readonly Row[]>;

/** A currency or a unit, or both, that the numbers can be shown in. */
export interface ChartRef {
  value: string;
  text: string;
}

/** With its value by field. */
export interface RefChoice extends ChartRef {
  refs: Row;
}

/** Found for other filters. */
const MAX_KEPT = 50;

/** The currencies or units in the rows of a round, by the `fields` that hold them: most rows first. */
export async function loadRefChoices(
  state: ReactiveTableState,
  fields: readonly string[],
  round: Pick<Round, "scope" | "signature">,
  ask: Ask,
): Promise<RefChoice[]> {
  if (fields.length === 0) return [];
  const source = state.tableDef.value!;
  const known = requestShareOf(state).refs;
  const only = fields.map((field) => onlyValueOf(source, field, round.scope.filter));
  let list = only.every((one) => one !== undefined)
    ? [Object.fromEntries(fields.map((field, i) => [field, only[i]!.value]))]
    : known.get(round, fields);
  if (!list) {
    list = await loadRefs(source, round.scope, fields, ask);
    known.set(round, fields, list);
  }
  const { t } = state.textOptions.value;
  return list.map((refs) => {
    const values = fields.map((field) => refs[field] ?? null);
    const [first] = values;
    const isPlain = values.length === 1 && first !== null && first !== "";
    return {
      refs,
      value: isPlain ? str(first) : JSON.stringify(values),
      text: values.map((value) => str(value ?? "") || t!("UI_FILTER_EMPTY")).join(" / "),
    };
  });
}

/** The currencies of a table, and which of them have rows for the filters they were found with. */
export interface FoundRefs {
  /** All there are without the filters of the user, those of the most rows first. */
  all: RefChoice[];
  /** The `value` of those that the filters leave. */
  there: ReadonlySet<string>;
}

/**
 * The currency of a page with `AsKpis`: one choice for the tiles and all charts that show amounts by
 * the same fields. Without tiles each chart has its own.
 */
export interface TableRef {
  /** Names the fields. */
  key: string;
  fields: readonly string[];
  /** The one the user has switched to. It stays while no row has it, and comes back with the rows. */
  asked: ShallowRef<string | undefined>;
  /** How many `AsKpis` are on the page: they have the switch, and the charts follow it. */
  leaders: ShallowRef<number>;
  /**
   * The one the leaders will show for the filters of now: that of the user, else that of the most
   * rows. They change to it together with their numbers, and the charts with theirs.
   */
  coming: () => RefChoice | undefined;
  /** Whether the filters of now leave rows with it. */
  has: (value: string) => boolean;
  /** Finds out what there is for the filters of now. */
  find: (epoch: string, ask: Ask) => Promise<FoundRefs>;
  /** The filters may be those of before again: what was found for them holds, without a request. */
  recall: (epoch: string) => void;
}

/**
 * The one to show. The order is that of all rows, not of those the filters leave: a filter moves to
 * another currency only when the rows have nothing in the present one.
 */
export function pickRef({ all, there }: FoundRefs, asked?: string): RefChoice | undefined {
  const isThere = ({ value }: RefChoice) => there.size === 0 || there.has(value);
  return all.find((one) => one.value === asked && isThere(one)) ?? all.find(isThere);
}

const tableRefs = new WeakMap<ReactiveTableState, Map<string, TableRef>>();

/** The {@link TableRef} of `fields`: always the same one. */
export function tableRefOf(state: ReactiveTableState, fields: readonly string[]): TableRef {
  let own = tableRefs.get(state);
  if (!own) tableRefs.set(state, (own = new Map()));
  const key = JSON.stringify(fields);
  let found = own.get(key);
  if (!found) own.set(key, (found = createTableRef(state, key, fields)));
  return found;
}

function createTableRef(
  state: ReactiveTableState,
  key: string,
  fields: readonly string[],
): TableRef {
  const { grouped } = state;
  const asked = shallowRef<string>();
  const now = shallowRef<FoundRefs>();
  /** Names the rows that were asked about last: an answer for others comes too late. */
  let last: string | undefined;
  const kept = new Map<string, FoundRefs>();
  /** Names the chosen rows and all of the page: the same filter may be one of the user or of the app. */
  const nameOf = (epoch: string) =>
    JSON.stringify(
      [grouped.scope(), grouped.base()].map((scope) => roundOf(scope, epoch).signature),
    );
  return {
    key,
    fields,
    asked,
    leaders: shallowRef(0),
    coming: () => now.value && pickRef(now.value, asked.value),
    has: (value) => !!now.value?.there.has(value),
    async find(epoch, ask) {
      const listOf = (scope: SelectionQuery) =>
        loadRefChoices(state, fields, roundOf(scope, epoch), ask);
      const name = (last = nameOf(epoch));
      const [base, own] = await Promise.all([listOf(grouped.base()), listOf(grouped.scope())]);
      const names = new Set(base.map(({ value }) => value));
      // A currency that came in between the two answers.
      const all = [...base, ...own.filter(({ value }) => !names.has(value))];
      const found = { all, there: new Set(own.map(({ value }) => value)) };
      if (kept.size >= MAX_KEPT) kept.clear();
      kept.set(name, found);
      if (last === name) now.value = found;
      return found;
    },
    recall(epoch) {
      const name = nameOf(epoch);
      const found = kept.get(name);
      if (!found) return;
      last = name;
      now.value = found;
    },
  };
}
