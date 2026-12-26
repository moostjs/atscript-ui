import { computed, ref, toValue, type MaybeRefOrGetter } from "../reactivity";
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
import { createDraftPaste } from "./filter-paste";
import type { ReactiveTableState } from "./types";
import { createWatcher } from "../units";

const clone = (c: FilterCondition): FilterCondition => ({ type: c.type, value: [...c.value] });

/**
 * The editing model of one column's filter — a cancel-safe draft of
 * `state.filters[column.path]`, the one the stock filter dialog and its
 * conditions tab edit, for a custom filter dialog alike.
 *
 * - `picked` — the values picked in the column's value picker (its plain
 *   `eq` conditions) while it has one (`pickerMode`, see
 *   `state.valuePickers`); `[]` without one — a picker declined while the
 *   draft is open turns its picks into `conditions`.
 * - `conditions` — the typed conditions, never empty: a blank one of the
 *   column's default condition stands in. `addCondition`, `removeCondition`,
 *   `updateCondition` and `applyShortcut` (one of `shortcuts`: the quick
 *   temporal filters of a date or date-time column) edit them.
 * - `paste` — adds each value of a pasted text (cells, a list) to the row at an index, when that
 *   is an "equals" or a "not equals"; `false` when it is one value, for the browser to paste.
 *   `pasteNote` says what became of it.
 * - `hint` — what to do first when the column takes no value yet: an amount
 *   stored in the smallest unit of a currency per row. `conditions` cannot be
 *   edited then.
 * - `reset()` seeds the draft from the applied filter — at call, and again
 *   whenever the column changes (`column` may be a getter or a ref: one
 *   dialog edits every column); call it to discard the edits. `clear()`
 *   empties the draft; `apply()` writes `picked` and the filled conditions to
 *   the column the draft is of — nothing filled removes its filter.
 *
 * It follows the column while started.
 */
export function createTableFilter(
  column: MaybeRefOrGetter<ColumnDef | null | undefined>,
  state: ReactiveTableState,
) {
  const current = computed(() => {
    const given = toValue(column);
    return given ? state.valuePickers.filterColumn(given) : undefined;
  });
  const spec = computed(() => (current.value ? columnFilter(current.value) : undefined));
  /** The column's filter kind — what its input and conditions follow. */
  const filterType = computed(() => spec.value?.kind);
  /** The conditions the column offers. */
  const availableConditions = computed<readonly FilterConditionType[]>(
    () => spec.value?.conditions ?? [],
  );
  /**
   * What to do before the column takes a value, else `undefined`: amounts stored in the smallest
   * unit need one currency (`@db.amount.minor.ref`).
   */
  const hint = computed(() =>
    spec.value?.locked ? state.textOptions.value.t?.("UI_FILTER_ONE_CURRENCY") : undefined,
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

  const pasting = createDraftPaste(() => current.value, state);
  function paste(index: number, text: string): boolean {
    const type = conditions.value[index]?.type;
    if (hint.value || (type !== "eq" && type !== "ne")) return false;
    // In place of what stands in the row.
    const others = () => conditions.value.filter((_, i) => i !== index);
    return pasting.paste(text, {
      type,
      own: others,
      whole: (next) => [...picked.value, ...next],
      write: (next) => (conditions.value = next),
      one: (value) => updateCondition(index, { value: [value] }),
    });
  }

  function reset() {
    pasting.forget();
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
    pasting.forget();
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
  const columnWatcher = createWatcher(
    [() => current.value?.path, () => !!pickerMode.value],
    ([path, withPicker], [was]) => {
      if (path !== was) reset();
      else if (!withPicker && picked.value.length > 0) {
        conditions.value = [...picked.value, ...conditions.value.filter(isFilled)];
        picked.value = [];
      }
    },
  );

  const filter = {
    /** The column as its inputs read values (`state.valuePickers.filterColumn`): pass it to them. */
    column: current,
    filterType,
    availableConditions,
    defaultCondition,
    hint,
    shortcuts,
    pickerMode,
    picked,
    conditions,
    filledCount,
    addCondition,
    removeCondition,
    updateCondition,
    applyShortcut,
    paste,
    pasteNote: pasting.pasteNote,
    reset,
    clear,
    apply,
  };
  return { filter, start: () => columnWatcher.start() };
}

/** The editing model of one column's filter (`createTableFilter`). */
export type TableFilterModel = ReturnType<typeof createTableFilter>["filter"];
