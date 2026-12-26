import type { PeriodUnit } from "@atscript/ui";
import { isFilled, sameConditions, type FilterCondition } from "@atscript/ui-table";
import { shallowRef, type ShallowRef } from "../../reactivity";
import type { ReactiveTableState } from "../types";

type Conditions = readonly FilterCondition[];

/** What a click in a chart has written into the filter of a field. */
export interface Choice {
  conditions: Conditions;
  /** The filter of before: it goes on limiting the charts, and comes back. */
  before: Conditions;
  /** The period asked for in the chart of the click. */
  period: PeriodUnit | undefined;
}

type Choices = ShallowRef<ReadonlyMap<string, Choice>>;
const choices = new WeakMap<ReactiveTableState, Choices>();

/** By field, one for all charts of a table. */
export function choicesOf(state: ReactiveTableState): Choices {
  let own = choices.get(state);
  if (!own) choices.set(state, (own = shallowRef(new Map())));
  return own;
}

export const NO_CONDITIONS: Conditions = [];

/** The user's filter on a field, and the click that wrote it, if one did. */
export function filterOn(
  state: ReactiveTableState,
  field: string,
): { conditions: Conditions; click: Choice | undefined } {
  const conditions = state.filters.value[field]?.filter(isFilled) ?? NO_CONDITIONS;
  const known = choicesOf(state).value.get(field);
  const isIts = known && sameConditions(known.conditions, conditions);
  return { conditions, click: isIts ? known : undefined };
}
