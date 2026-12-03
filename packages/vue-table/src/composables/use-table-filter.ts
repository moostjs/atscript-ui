import { computed, ref, toValue, watch, type MaybeRefOrGetter } from "vue";
import type { ColumnDef } from "@atscript/ui";
import {
  columnFilter,
  isFilled,
  isSimpleEq,
  isTemporalKind,
  temporalShortcuts,
  type FilterCondition,
  type FilterConditionType,
  type TemporalShortcut,
} from "@atscript/ui-table";
import type { ReactiveTableState } from "../types";

const clone = (c: FilterCondition): FilterCondition => ({ type: c.type, value: [...c.value] });

/**
 * The editing model of one column's filter — a cancel-safe draft of
 * `state.filters[column.path]`, the one the stock filter dialog and its
 * conditions tab edit (since 0.1.208), for a custom filter dialog alike.
 *
 * - `picked` — the values picked in the column's value picker (its plain
 *   `eq` conditions) while it has one (`pickerMode`, see
 *   `state.valuePickers`); `[]` without one — a picker declined while the
 *   draft is open turns its picks into `conditions`.
 * - `conditions` — the typed conditions, never empty: a blank one of the
 *   column's default condition stands in. `addCondition`, `removeCondition`,
 *   `updateCondition` and `applyShortcut` (one of `shortcuts`: the quick
 *   temporal filters of a date or date-time column) edit them.
 * - `reset()` seeds the draft from the applied filter — at call, and again
 *   whenever the column changes (`column` may be a getter or a ref: one
 *   dialog edits every column); call it to discard the edits. `clear()`
 *   empties the draft; `apply()` writes `picked` and the filled conditions to
 *   the column the draft is of — nothing filled removes its filter.
 *
 * Takes `state` rather than injecting it; call it in `setup` (it watches
 * the column).
 */
export function useTableFilter(
  column: MaybeRefOrGetter<ColumnDef | null | undefined>,
  state: ReactiveTableState,
) {
  const current = computed(() => toValue(column) ?? undefined);
  const spec = computed(() => (current.value ? columnFilter(current.value) : undefined));
  /** The column's filter kind — what its input and conditions follow. */
  const filterType = computed(() => spec.value?.kind);
  /** The conditions the column offers. */
  const availableConditions = computed<readonly FilterConditionType[]>(
    () => spec.value?.conditions ?? [],
  );
  /** The condition a new row starts with. */
  const defaultCondition = computed<FilterConditionType>(
    () => spec.value?.defaultCondition ?? "eq",
  );
  /** Quick temporal filters (relative: a saved filter keeps its meaning), worded in the table's texts. */
  const shortcuts = computed<TemporalShortcut[]>(() =>
    filterType.value && isTemporalKind(filterType.value)
      ? temporalShortcuts(state.textOptions.value.t)
      : [],
  );
  /** The column's value picker (`state.valuePickers.mode`), `undefined` without one. */
  const pickerMode = computed(() =>
    current.value ? state.valuePickers.mode(current.value) : undefined,
  );

  const picked = ref<FilterCondition[]>([]);
  const conditions = ref<FilterCondition[]>([]);
  const filledCount = computed(() => conditions.value.filter(isFilled).length);

  const blank = (): FilterCondition[] => [{ type: defaultCondition.value, value: [] }];

  function reset() {
    const col = current.value;
    const applied = (col && state.filters.value[col.path]) ?? [];
    const withPicker = !!pickerMode.value;
    picked.value = withPicker ? applied.filter(isSimpleEq).map(clone) : [];
    const typed = (withPicker ? applied.filter((c) => !isSimpleEq(c)) : applied).map(clone);
    conditions.value = typed.length > 0 ? typed : blank();
  }

  function addCondition() {
    conditions.value = [...conditions.value, ...blank()];
  }

  function removeCondition(index: number) {
    const next = conditions.value.filter((_, i) => i !== index);
    conditions.value = next.length > 0 ? next : blank();
  }

  function updateCondition(index: number, update: Partial<FilterCondition>) {
    conditions.value = conditions.value.map((c, i) => (i === index ? { ...c, ...update } : c));
  }

  function applyShortcut(shortcut: TemporalShortcut) {
    conditions.value = shortcut.conditions.map(clone);
  }

  function clear() {
    picked.value = [];
    conditions.value = blank();
  }

  function apply() {
    const col = current.value;
    if (col)
      state.setFieldFilter(col.path, [...picked.value, ...conditions.value.filter(isFilled)]);
  }

  reset();
  // Another column: its own draft. A declined picker: its picks become typed conditions.
  watch([() => current.value?.path, () => !!pickerMode.value], ([path, withPicker], [was]) => {
    if (path !== was) reset();
    else if (!withPicker && picked.value.length > 0) {
      conditions.value = [...picked.value, ...conditions.value.filter(isFilled)];
      picked.value = [];
    }
  });

  return {
    filterType,
    availableConditions,
    defaultCondition,
    shortcuts,
    pickerMode,
    picked,
    conditions,
    filledCount,
    addCondition,
    removeCondition,
    updateCondition,
    applyShortcut,
    reset,
    clear,
    apply,
  };
}

/** The model {@link useTableFilter} returns. Since 0.1.208. */
export type TableFilterModel = ReturnType<typeof useTableFilter>;
